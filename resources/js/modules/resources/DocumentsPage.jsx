import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { api, apiForm, validationSummary } from '../../api/client';
import { RegistryDrawer } from '../../components/shared/RegistryDrawer';
import { Button } from '../../components/ui/Button';
import { useToast } from '../../components/ui/ToastProvider';
import { useAuth } from '../../hooks/useAuth';
import { can, displayRecordTitle } from '../../utils/permissions';
import { resolveCrudPaths, resolveResourceConfig } from './resourceConfigs';
import { ResourceActionGrid, ResourceEmpty, ResourceShell } from './ResourceShell';

const SECTIONS = ['overview', 'records', 'folders', 'validation', 'expiring', 'create', 'exports'];
const DOC_LIST_SECTIONS = ['records', 'validation', 'expiring', 'exports'];

const EDIT_FIELDS = [
    { name: 'title', label: 'Titre', type: 'text', required: true },
    { name: 'document_type', label: 'Type', type: 'text' },
    { name: 'confidentiality', label: 'Confidentialite', type: 'select', options: [['public', 'Public'], ['internal', 'Interne'], ['confidential', 'Confidentiel'], ['restricted', 'Restreint']] },
    { name: 'module_key', label: 'Module', type: 'text' },
    { name: 'location_id', label: 'Localisation', type: 'location' },
    { name: 'expires_at', label: 'Expire le', type: 'date' },
];

function formatDate(value) {
    if (!value) return '—';
    return String(value).slice(0, 10);
}

function statusTone(value) {
    const text = String(value || '').toLowerCase();
    if (['validated', 'active'].some((t) => text.includes(t))) return 'success';
    if (['rejected', 'expired', 'archived'].some((t) => text.includes(t))) return 'danger';
    if (['pending', 'draft'].some((t) => text.includes(t))) return 'warning';
    return 'soft';
}

function emptyUploadForm() {
    return {
        title: '',
        document_type: 'rapport',
        confidentiality: 'internal',
        document_folder_id: '',
        location_id: '',
        module_key: 'documents',
        expires_at: '',
        file: null,
    };
}

function emptyFolderForm() {
    return {
        name: '',
        location_id: '',
        module_key: 'documents',
        description: '',
    };
}

export default function DocumentsPage() {
    const { section = 'overview' } = useParams();
    const config = resolveResourceConfig('documents');
    const { auth } = useAuth();
    const toast = useToast();
    const navigate = useNavigate();
    const crud = useMemo(() => resolveCrudPaths('documents'), []);

    const [overview, setOverview] = useState(null);
    const [locations, setLocations] = useState([]);
    const [folders, setFolders] = useState([]);
    const [documents, setDocuments] = useState([]);
    const [loading, setLoading] = useState(true);
    const [loadingList, setLoadingList] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [validating, setValidating] = useState(false);
    const [error, setError] = useState('');
    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState('');
    const [detail, setDetail] = useState(null);
    const [editing, setEditing] = useState(false);
    const [uploadForm, setUploadForm] = useState(emptyUploadForm);
    const [folderForm, setFolderForm] = useState(emptyFolderForm);
    const [folderCreateOpen, setFolderCreateOpen] = useState(false);

    const canUpdate = can(auth, 'documents', 'update');
    const canDelete = can(auth, 'documents', 'delete');
    const canCreate = can(auth, 'documents', 'create');
    const canApprove = can(auth, 'documents', 'approve');

    const availableSections = useMemo(() => {
        const items = ['overview', 'records', 'folders', 'validation', 'expiring'];
        if (canCreate) items.push('create');
        if (can(auth, 'documents', 'export')) items.push('exports');
        return items;
    }, [auth, canCreate]);

    const loadOverview = useCallback(async () => {
        setLoading(true);
        setError('');
        try {
            const [summary, locationResponse, foldersResponse] = await Promise.all([
                api('/v1/documents/summary'),
                api('/locations').catch(() => ({ locations: [] })),
                api('/v1/documents/folders?per_page=100').catch(() => ({ folders: [] })),
            ]);
            setOverview(summary);
            setLocations(locationResponse.locations || []);
            setFolders(foldersResponse.folders || summary.folders || []);
        } catch (requestError) {
            setError(validationSummary(requestError));
        } finally {
            setLoading(false);
        }
    }, []);

    const loadDocuments = useCallback(async (targetSection = section, nextSearch = search, nextStatus = statusFilter) => {
        setLoadingList(true);
        try {
            const params = new URLSearchParams({ per_page: '100' });
            if (nextSearch.trim()) params.set('search', nextSearch.trim());

            if (targetSection === 'validation') {
                params.set('validation_status', 'pending');
            } else if (targetSection === 'expiring') {
                params.set('expiring_soon', '1');
            } else if (nextStatus) {
                params.set('validation_status', nextStatus);
            }

            const response = await api(`/v1/documents?${params.toString()}`);
            setDocuments(response.documents || []);
        } catch (requestError) {
            toast.error(validationSummary(requestError));
            setDocuments([]);
        } finally {
            setLoadingList(false);
        }
    }, [section, search, statusFilter, toast]);

    const loadFolders = useCallback(async (nextSearch = search) => {
        setLoadingList(true);
        try {
            const params = new URLSearchParams({ per_page: '100' });
            if (nextSearch.trim()) params.set('search', nextSearch.trim());
            const response = await api(`/v1/documents/folders?${params.toString()}`);
            setFolders(response.folders || []);
        } catch (requestError) {
            toast.error(validationSummary(requestError));
            setFolders([]);
        } finally {
            setLoadingList(false);
        }
    }, [search, toast]);

    useEffect(() => {
        loadOverview();
    }, [loadOverview]);

    useEffect(() => {
        setSearch('');
        setStatusFilter('');
        setFolderCreateOpen(false);
    }, [section]);

    useEffect(() => {
        if (!DOC_LIST_SECTIONS.includes(section)) return undefined;
        const timer = setTimeout(() => loadDocuments(section, search, statusFilter), 250);
        return () => clearTimeout(timer);
    }, [section, search, statusFilter, loadDocuments]);

    useEffect(() => {
        if (section !== 'folders') return undefined;
        const timer = setTimeout(() => loadFolders(search), 250);
        return () => clearTimeout(timer);
    }, [section, search, loadFolders]);

    if (!SECTIONS.includes(section) || !availableSections.includes(section)) {
        return <Navigate to="/modules/documents/overview" replace />;
    }

    const summary = overview?.summary || {};
    const statistics = overview?.statistics || {};

    async function openRecord(item, startEditing = false) {
        setEditing(startEditing && canUpdate);
        setDetail(item);
        try {
            const response = await api(crud.detailPath(item.id));
            setDetail(response.record || item);
        } catch {
            setDetail(item);
        }
    }

    async function saveRecord(payload) {
        if (!detail?.id || !canUpdate) return;
        setSubmitting(true);
        try {
            const response = await api(crud.updatePath(detail.id), { method: 'PUT', body: payload });
            setDetail(response.record || { ...detail, ...payload });
            setEditing(false);
            toast.success('Document mis a jour.');
            await loadOverview();
            if (DOC_LIST_SECTIONS.includes(section)) await loadDocuments();
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        } finally {
            setSubmitting(false);
        }
    }

    async function deleteRecord(item) {
        if (!canDelete) return;
        if (!window.confirm(`Confirmer la suppression de « ${item.title || item.name || item.id} » ?`)) return;
        try {
            const response = await api(crud.deletePath(item.id), { method: 'DELETE' });
            toast.success(response.message || 'Document supprime.');
            if (detail?.id === item.id) {
                setDetail(null);
                setEditing(false);
            }
            await loadOverview();
            if (DOC_LIST_SECTIONS.includes(section)) await loadDocuments();
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        }
    }

    async function deleteFolder(item) {
        if (!canDelete) return;
        if (!window.confirm(`Confirmer la suppression du dossier « ${item.name} » ?`)) return;
        try {
            await api(`/v1/registry/documents-folders/${item.id}`, { method: 'DELETE' });
            toast.success('Dossier supprime.');
            await loadOverview();
            await loadFolders();
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        }
    }

    function downloadDocument(item) {
        if (!item?.id) return;
        window.open(`/api/v1/documents/${item.id}/download`, '_blank', 'noopener,noreferrer');
    }

    async function validateDocument(item, decision, comments = '') {
        if (!item?.id || !canApprove) return;
        setValidating(true);
        try {
            const response = await api(`/v1/documents/${item.id}/validate`, {
                method: 'POST',
                body: { decision, comments: comments || null },
            });
            setDetail(response.document || { ...item, validation_status: decision });
            toast.success(decision === 'validated' ? 'Document valide.' : decision === 'rejected' ? 'Document rejete.' : 'Document archive.');
            await loadOverview();
            if (DOC_LIST_SECTIONS.includes(section)) await loadDocuments();
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        } finally {
            setValidating(false);
        }
    }

    async function submitUpload(event) {
        event.preventDefault();
        setSubmitting(true);
        try {
            const body = new FormData();
            Object.entries(uploadForm).forEach(([key, value]) => {
                if (key === 'file') {
                    if (value) body.append('file', value);
                    return;
                }
                if (value !== null && value !== undefined && value !== '') body.append(key, value);
            });
            await apiForm('/v1/documents', body);
            toast.success('Document depose.');
            setUploadForm(emptyUploadForm());
            await loadOverview();
            navigate('/modules/documents/records');
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        } finally {
            setSubmitting(false);
        }
    }

    async function submitFolder(event) {
        event.preventDefault();
        setSubmitting(true);
        try {
            const payload = { ...folderForm };
            Object.keys(payload).forEach((key) => {
                if (payload[key] === '') payload[key] = null;
            });
            await api('/v1/documents/folders', { method: 'POST', body: payload });
            toast.success('Dossier cree.');
            setFolderForm(emptyFolderForm());
            setFolderCreateOpen(false);
            await loadOverview();
            await loadFolders();
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        } finally {
            setSubmitting(false);
        }
    }

    function openExport(format) {
        window.open(`/api/v1/exports/documents/${format}`, '_blank', 'noopener,noreferrer');
    }

    function listTitle() {
        if (section === 'validation') return 'File de validation';
        if (section === 'expiring') return 'Echeances documentaires';
        if (section === 'exports') return 'Exports GED';
        return 'Registre documents';
    }

    return (
        <ResourceShell
            config={config}
            auth={auth}
            section={section}
            stats={summary}
            metaRight={(
                <>
                    <span className="role-chip">{summary.documents_total ?? 0} docs</span>
                    <small>{summary.folders_total ?? 0} dossier(s)</small>
                </>
            )}
        >
            {error && <p className="form-error" role="alert">{error}</p>}
            {(loading || loadingList) && <p className="loading">Chargement GED...</p>}

            {!loading && section === 'overview' && (
                <>
                    <ResourceActionGrid
                        config={config}
                        auth={auth}
                        counts={{
                            records: summary.documents_total || 0,
                            folders: summary.folders_total || 0,
                            pending: summary.pending_documents || 0,
                            expiring: summary.expiring_soon || 0,
                        }}
                    />

                    <section className="hr-alert-grid" aria-label="Alertes GED">
                        <article className={(summary.pending_documents || 0) > 0 ? 'tone-warning' : undefined}>
                            <strong>{summary.pending_documents ?? 0}</strong>
                            <span>Documents en attente de validation</span>
                        </article>
                        <article className={(summary.expiring_soon || 0) > 0 ? 'tone-warning' : undefined}>
                            <strong>{summary.expiring_soon ?? 0}</strong>
                            <span>Expirations sous 30 jours</span>
                        </article>
                        <article className={(summary.expired_documents || 0) > 0 ? 'tone-warning' : undefined}>
                            <strong>{summary.expired_documents ?? 0}</strong>
                            <span>Documents expires</span>
                        </article>
                        <article>
                            <strong>{summary.restricted_documents ?? 0}</strong>
                            <span>Confidentiels / restreints</span>
                        </article>
                        <article className="tone-success">
                            <strong>{summary.validated_documents ?? 0}</strong>
                            <span>Documents valides</span>
                        </article>
                        <article>
                            <strong>{summary.folders_total ?? 0}</strong>
                            <span>Dossiers de classement</span>
                        </article>
                    </section>

                    {Array.isArray(statistics.by_module) && statistics.by_module.length > 0 && (
                        <section className="resource-side-strip">
                            <strong>Par module</strong>
                            <div className="resource-chip-row">
                                {statistics.by_module.slice(0, 10).map((row) => (
                                    <span key={row.module || 'n/a'}>{row.module || 'N/A'} · {row.total}</span>
                                ))}
                            </div>
                        </section>
                    )}

                    {Array.isArray(statistics.pending_documents) && statistics.pending_documents.length > 0 && (
                        <section className="admin-directory-card hr-overview-list">
                            <div className="admin-form-section-head">
                                <strong>File de validation</strong>
                                <small>
                                    Prioriser les pieces en attente.
                                    {' '}
                                    <Link to="/modules/documents/validation">Ouvrir Validation</Link>
                                </small>
                            </div>
                            <ul>
                                {statistics.pending_documents.slice(0, 8).map((item) => (
                                    <li key={item.id}>
                                        <button type="button" className="linkish" onClick={() => openRecord(item, false)}>
                                            {item.title || item.reference || `Doc #${item.id}`}
                                        </button>
                                        <span>{item.document_type || '—'} · {item.confidentiality || '—'}</span>
                                    </li>
                                ))}
                            </ul>
                        </section>
                    )}
                </>
            )}

            {!loading && !loadingList && DOC_LIST_SECTIONS.includes(section) && (
                <section className="admin-directory-card">
                    <div className="admin-directory-head">
                        <div>
                            <strong>{listTitle()}</strong>
                            <small>{documents.length} resultat(s)</small>
                        </div>
                        <div className="table-header-actions">
                            {section === 'exports' && can(auth, 'documents', 'export') && (
                                <>
                                    <button className="ghost-button button-sm" type="button" onClick={() => openExport('pdf')}>PDF</button>
                                    <button className="primary-button button-sm" type="button" onClick={() => openExport('excel')}>Excel</button>
                                </>
                            )}
                            {section === 'records' && canCreate && (
                                <Link className="primary-button button-sm" to="/modules/documents/create">Deposer</Link>
                            )}
                            {section === 'validation' && (
                                <Link className="ghost-button button-sm" to="/modules/documents/records">Tous les documents</Link>
                            )}
                        </div>
                    </div>

                    <div className="roles-toolbar" style={{ margin: 16, boxShadow: 'none' }}>
                        <div className="roles-search">
                            <label htmlFor="ged-search">Rechercher</label>
                            <input
                                id="ged-search"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder="Titre, reference, type..."
                            />
                        </div>
                        {section === 'records' && (
                            <div className="roles-search">
                                <label htmlFor="ged-status-filter">Validation</label>
                                <select id="ged-status-filter" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                                    <option value="">Tous</option>
                                    <option value="pending">En attente</option>
                                    <option value="validated">Valides</option>
                                    <option value="rejected">Rejetes</option>
                                    <option value="archived">Archives</option>
                                </select>
                            </div>
                        )}
                    </div>

                    {documents.length === 0 ? (
                        <ResourceEmpty
                            title={section === 'validation' ? 'Aucun document en attente' : section === 'expiring' ? 'Aucune echeance proche' : 'Aucun document'}
                            text={section === 'validation' ? 'La file de validation est vide.' : 'Deposez un document pour alimenter la GED.'}
                            actionTo={canCreate ? '/modules/documents/create' : null}
                            actionLabel="Deposer un document"
                        />
                    ) : (
                        <div className="admin-directory-list">
                            {documents.map((item) => (
                                <article className="admin-person-row resource-record-row has-actions" key={item.id}>
                                    <div className="admin-person-identity">
                                        <b className="tone-manager">{(item.title || 'DO').slice(0, 2).toUpperCase()}</b>
                                        <div>
                                            <strong>{item.title || item.reference || `Doc #${item.id}`}</strong>
                                            <small>{item.document_type || 'Document'} · {item.folder?.name || 'Sans dossier'}</small>
                                        </div>
                                    </div>
                                    <div className="admin-person-meta">
                                        <span>{item.confidentiality || '—'}</span>
                                        <small>Confidentialite</small>
                                    </div>
                                    <div className="admin-person-meta">
                                        <span>{formatDate(item.expires_at || item.created_at)}</span>
                                        <small>{item.expires_at ? 'Expiration' : 'Cree le'}</small>
                                    </div>
                                    <div className="admin-person-status">
                                        <i className={`status-pill ${statusTone(item.validation_status)}`}>{item.validation_status || '—'}</i>
                                    </div>
                                    <div className="table-actions registry-row-actions">
                                        <button className="ghost-button button-sm" type="button" onClick={() => openRecord(item, false)}>Voir</button>
                                        <button className="ghost-button button-sm" type="button" onClick={() => downloadDocument(item)}>Telecharger</button>
                                        {canApprove && item.validation_status === 'pending' && (
                                            <button className="primary-button button-sm" type="button" disabled={validating} onClick={() => validateDocument(item, 'validated')}>Valider</button>
                                        )}
                                        {canUpdate && (
                                            <button className="ghost-button button-sm" type="button" onClick={() => openRecord(item, true)}>Edit</button>
                                        )}
                                        {canDelete && (
                                            <button className="danger-button button-sm" type="button" onClick={() => deleteRecord(item)}>Suppr.</button>
                                        )}
                                    </div>
                                </article>
                            ))}
                        </div>
                    )}
                </section>
            )}

            {!loading && !loadingList && section === 'folders' && (
                <section className="admin-directory-card hr-ops-panel">
                    <div className="admin-directory-head">
                        <div>
                            <strong>Dossiers GED</strong>
                            <small>{folders.length} dossier(s) de classement</small>
                        </div>
                        <div className="table-header-actions">
                            {canCreate && (
                                <Button type="button" size="sm" variant={folderCreateOpen ? 'ghost' : 'primary'} onClick={() => setFolderCreateOpen((v) => !v)}>
                                    {folderCreateOpen ? 'Fermer' : 'Nouveau dossier'}
                                </Button>
                            )}
                        </div>
                    </div>

                    {folderCreateOpen && (
                        <form className="hr-inline-form" style={{ margin: 16 }} onSubmit={submitFolder}>
                            <label>Nom
                                <input value={folderForm.name} onChange={(e) => setFolderForm({ ...folderForm, name: e.target.value })} required />
                            </label>
                            <label>Module
                                <input value={folderForm.module_key} onChange={(e) => setFolderForm({ ...folderForm, module_key: e.target.value })} />
                            </label>
                            <label>Localisation
                                <select value={folderForm.location_id} onChange={(e) => setFolderForm({ ...folderForm, location_id: e.target.value })}>
                                    <option value="">Global</option>
                                    {locations.map((location) => <option key={location.id} value={location.id}>{location.name}</option>)}
                                </select>
                            </label>
                            <label className="span-2">Description
                                <textarea value={folderForm.description} onChange={(e) => setFolderForm({ ...folderForm, description: e.target.value })} rows={2} />
                            </label>
                            <div className="hr-inline-form-actions">
                                <Button loading={submitting}>Creer le dossier</Button>
                            </div>
                        </form>
                    )}

                    <div className="roles-toolbar" style={{ margin: 16, boxShadow: 'none' }}>
                        <div className="roles-search">
                            <label htmlFor="ged-folder-search">Rechercher</label>
                            <input id="ged-folder-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Nom, code, module..." />
                        </div>
                    </div>

                    {folders.length === 0 ? (
                        <ResourceEmpty
                            title="Aucun dossier"
                            text="Creez un dossier pour classer les pieces GED."
                            actionTo={null}
                            actionLabel={null}
                        />
                    ) : (
                        <div className="admin-directory-list">
                            {folders.map((item) => (
                                <article className="admin-person-row resource-record-row has-actions" key={item.id}>
                                    <div className="admin-person-identity">
                                        <b className="tone-agent">DO</b>
                                        <div>
                                            <strong>{item.name}</strong>
                                            <small>{item.code || '—'} · {item.module_key || 'Transversal'}</small>
                                        </div>
                                    </div>
                                    <div className="admin-person-meta">
                                        <span>{item.location?.name || 'Global'}</span>
                                        <small>Localisation</small>
                                    </div>
                                    <div className="admin-person-meta">
                                        <span>{item.documents_count ?? item.documents?.length ?? 0}</span>
                                        <small>Documents</small>
                                    </div>
                                    <div className="admin-person-status">
                                        <i className="status-pill soft">dossier</i>
                                    </div>
                                    <div className="table-actions registry-row-actions">
                                        <Link className="ghost-button button-sm" to="/modules/documents/records">Voir docs</Link>
                                        {canDelete && (
                                            <button className="danger-button button-sm" type="button" onClick={() => deleteFolder(item)}>Suppr.</button>
                                        )}
                                    </div>
                                </article>
                            ))}
                        </div>
                    )}
                </section>
            )}

            {!loading && section === 'create' && canCreate && (
                <form className="admin-create-page" onSubmit={submitUpload}>
                    <section className="admin-form-card">
                        <div className="admin-form-section">
                            <div className="admin-form-section-head">
                                <strong>Deposer un document</strong>
                                <small>Depot fichier avec confidentialite et classement.</small>
                            </div>
                            <div className="admin-form-grid">
                                <label htmlFor="ged-title">Titre
                                    <input id="ged-title" value={uploadForm.title} onChange={(e) => setUploadForm({ ...uploadForm, title: e.target.value })} required />
                                </label>
                                <label htmlFor="ged-type">Type
                                    <select id="ged-type" value={uploadForm.document_type} onChange={(e) => setUploadForm({ ...uploadForm, document_type: e.target.value })} required>
                                        <option value="rapport">Rapport</option>
                                        <option value="contrat">Contrat</option>
                                        <option value="politique">Politique</option>
                                        <option value="preuve">Preuve / piece</option>
                                        <option value="financier">Document financier</option>
                                        <option value="rh">RH</option>
                                        <option value="autre">Autre</option>
                                    </select>
                                </label>
                                <label htmlFor="ged-conf">Confidentialite
                                    <select id="ged-conf" value={uploadForm.confidentiality} onChange={(e) => setUploadForm({ ...uploadForm, confidentiality: e.target.value })} required>
                                        <option value="public">Public</option>
                                        <option value="internal">Interne</option>
                                        <option value="confidential">Confidentiel</option>
                                        <option value="restricted">Restreint</option>
                                    </select>
                                </label>
                                <label htmlFor="ged-folder">Dossier
                                    <select id="ged-folder" value={uploadForm.document_folder_id} onChange={(e) => setUploadForm({ ...uploadForm, document_folder_id: e.target.value })}>
                                        <option value="">Aucun</option>
                                        {folders.map((folder) => <option key={folder.id} value={folder.id}>{folder.name}</option>)}
                                    </select>
                                </label>
                                <label htmlFor="ged-location">Localisation
                                    <select id="ged-location" value={uploadForm.location_id} onChange={(e) => setUploadForm({ ...uploadForm, location_id: e.target.value })}>
                                        <option value="">Global</option>
                                        {locations.map((location) => <option key={location.id} value={location.id}>{location.name}</option>)}
                                    </select>
                                </label>
                                <label htmlFor="ged-expires">Expiration
                                    <input id="ged-expires" type="date" value={uploadForm.expires_at} onChange={(e) => setUploadForm({ ...uploadForm, expires_at: e.target.value })} />
                                </label>
                                <label htmlFor="ged-file" className="span-2">Fichier
                                    <input id="ged-file" type="file" onChange={(e) => setUploadForm({ ...uploadForm, file: e.target.files?.[0] || null })} required />
                                </label>
                            </div>
                        </div>
                    </section>
                    <div className="roles-savebar dirty">
                        <div>
                            <strong>Pret a deposer</strong>
                            <small>{uploadForm.title || 'Nouveau document GED'}</small>
                        </div>
                        <div className="roles-savebar-actions">
                            <Button type="button" variant="ghost" onClick={() => navigate('/modules/documents/records')} disabled={submitting}>Annuler</Button>
                            <Button loading={submitting}>Deposer</Button>
                        </div>
                    </div>
                </form>
            )}

            <RegistryDrawer
                open={Boolean(detail)}
                record={detail}
                editing={editing}
                fields={EDIT_FIELDS}
                locations={locations}
                canEdit={canUpdate}
                canApprove={canApprove}
                submitting={submitting}
                validating={validating}
                title={displayRecordTitle(detail || {})}
                onClose={() => { setDetail(null); setEditing(false); }}
                onEdit={() => setEditing(true)}
                onCancelEdit={() => setEditing(false)}
                onSave={saveRecord}
                onDownload={downloadDocument}
                onValidate={validateDocument}
            />
        </ResourceShell>
    );
}
