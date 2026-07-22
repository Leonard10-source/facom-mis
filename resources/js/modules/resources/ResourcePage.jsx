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

const SECTIONS = ['overview', 'records', 'create', 'exports'];

const EDIT_FIELDS = {
    documents: [
        { name: 'title', label: 'Titre', type: 'text', required: true },
        { name: 'document_type', label: 'Type', type: 'text' },
        { name: 'confidentiality', label: 'Confidentialite', type: 'select', options: [['public', 'Public'], ['internal', 'Interne'], ['confidential', 'Confidentiel'], ['restricted', 'Restreint']] },
        { name: 'module_key', label: 'Module', type: 'text' },
        { name: 'location_id', label: 'Localisation', type: 'location' },
        { name: 'expires_at', label: 'Expire le', type: 'date' },
    ],
    training: [
        { name: 'title', label: 'Titre', type: 'text', required: true },
        { name: 'topic', label: 'Theme', type: 'text' },
        { name: 'facilitator', label: 'Facilitateur', type: 'text' },
        { name: 'venue', label: 'Lieu', type: 'text' },
        { name: 'status', label: 'Statut', type: 'select', options: [['planned', 'Planifiee'], ['ongoing', 'En cours'], ['completed', 'Terminee'], ['cancelled', 'Annulee']] },
        { name: 'workflow_status', label: 'Workflow', type: 'text' },
        { name: 'location_id', label: 'Localisation', type: 'location' },
        { name: 'project_id', label: 'Projet', type: 'project' },
        { name: 'starts_at', label: 'Debut', type: 'date' },
        { name: 'ends_at', label: 'Fin', type: 'date' },
        { name: 'target_participants', label: 'Participants cibles', type: 'number' },
    ],
    assets: [
        { name: 'name', label: 'Nom', type: 'text', required: true },
        { name: 'category', label: 'Categorie', type: 'text' },
        { name: 'serial_number', label: 'N° serie', type: 'text' },
        { name: 'condition', label: 'Etat', type: 'select', options: [['new', 'Neuf'], ['good', 'Bon'], ['fair', 'Correct'], ['poor', 'Mauvais'], ['damaged', 'Endommage']] },
        { name: 'status', label: 'Statut', type: 'select', options: [['available', 'Disponible'], ['assigned', 'Affecte'], ['maintenance', 'Maintenance'], ['retired', 'Retire'], ['lost', 'Perdu']] },
        { name: 'currency', label: 'Devise', type: 'text' },
        { name: 'location_id', label: 'Localisation', type: 'location' },
        { name: 'project_id', label: 'Projet', type: 'project' },
        { name: 'purchase_date', label: 'Date achat', type: 'date' },
        { name: 'purchase_value', label: 'Valeur achat', type: 'number' },
        { name: 'current_value', label: 'Valeur actuelle', type: 'number' },
    ],
};

function formatDate(value) {
    if (!value) return '—';
    return new Date(value).toLocaleString('fr-FR');
}

function statusTone(value) {
    const text = String(value || '').toLowerCase();
    if (['active', 'available', 'validated', 'completed', 'certified', 'present', 'good', 'new'].some((t) => text.includes(t))) return 'success';
    if (['rejected', 'cancelled', 'lost', 'retired', 'expired', 'damaged', 'poor'].some((t) => text.includes(t))) return 'danger';
    if (['pending', 'draft', 'planned', 'submitted', 'maintenance', 'fair'].some((t) => text.includes(t))) return 'warning';
    return 'soft';
}

function initialForm(menuKey, mode = 'folder') {
    if (menuKey === 'documents' && mode === 'document') {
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

    if (menuKey === 'documents') {
        return { name: '', location_id: '', module_key: 'documents', description: '', is_active: true };
    }

    if (menuKey === 'training') {
        return {
            title: '',
            topic: '',
            facilitator: '',
            venue: '',
            status: 'planned',
            workflow_status: 'draft',
            location_id: '',
            project_id: '',
            starts_at: '',
            ends_at: '',
            target_participants: '',
        };
    }

    return {
        name: '',
        category: '',
        serial_number: '',
        currency: 'USD',
        condition: 'good',
        status: 'available',
        location_id: '',
        project_id: '',
        purchase_date: '',
        purchase_value: '',
        current_value: '',
    };
}

function recordTitle(menuKey, item) {
    if (menuKey === 'documents') return item.title || item.name || item.code || `Doc #${item.id}`;
    if (menuKey === 'training') return item.title || item.topic || `Session #${item.id}`;
    return item.name || item.asset_code || displayRecordTitle(item);
}

function recordMeta(menuKey, item) {
    if (menuKey === 'documents') {
        return {
            primary: item.document_type || item.module_key || 'Document',
            secondary: item.confidentiality || item.code || '—',
            status: item.validation_status || (item.is_active === false ? 'inactive' : 'active'),
            when: item.expires_at || item.created_at,
        };
    }
    if (menuKey === 'training') {
        return {
            primary: item.facilitator || 'Sans facilitateur',
            secondary: item.venue || item.location?.name || 'Lieu non defini',
            status: item.status || item.workflow_status || 'planned',
            when: item.starts_at || item.created_at,
        };
    }
    return {
        primary: item.category || item.serial_number || 'Actif',
        secondary: item.location?.name || 'Global',
        status: item.status || item.condition || 'available',
        when: item.purchase_date || item.created_at,
    };
}

export default function ResourcePage({ menuKey: forcedKey }) {
    const params = useParams();
    const menuKey = forcedKey || params.menuKey;
    const section = params.section || 'overview';
    const config = resolveResourceConfig(menuKey);
    const { auth } = useAuth();
    const toast = useToast();
    const navigate = useNavigate();

    const [data, setData] = useState(null);
    const [locations, setLocations] = useState([]);
    const [projects, setProjects] = useState([]);
    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState('');
    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState('');
    const [createMode, setCreateMode] = useState(menuKey === 'documents' ? 'document' : 'folder');
    const [form, setForm] = useState(() => initialForm(menuKey, menuKey === 'documents' ? 'document' : 'folder'));
    const [detail, setDetail] = useState(null);
    const [editing, setEditing] = useState(false);
    const [registryRecords, setRegistryRecords] = useState([]);
    const [validating, setValidating] = useState(false);

    const crud = useMemo(() => resolveCrudPaths(menuKey), [menuKey]);
    const canUpdate = can(auth, menuKey, 'update');
    const canDelete = can(auth, menuKey, 'delete');
    const canApprove = can(auth, menuKey, 'approve');

    const availableSections = useMemo(() => {
        const items = ['overview', 'records'];
        if (can(auth, menuKey, 'create')) items.push('create');
        if (can(auth, menuKey, 'export')) items.push('exports');
        return items;
    }, [auth, menuKey]);

    const load = useCallback(async () => {
        if (!config) return;
        setLoading(true);
        setError('');
        try {
            const [summary, locationResponse, projectResponse] = await Promise.all([
                api(config.endpoint),
                api('/locations').catch(() => ({ locations: [] })),
                api('/v1/projects?per_page=100').catch(() => ({ projects: [] })),
            ]);
            setData(summary);
            setLocations(locationResponse.locations || []);
            setProjects(projectResponse.projects || []);
            if (menuKey !== 'documents') {
                setRegistryRecords(Array.isArray(summary?.[config.collection]) ? summary[config.collection] : []);
            }
        } catch (requestError) {
            setError(validationSummary(requestError));
        } finally {
            setLoading(false);
        }
    }, [config, menuKey]);

    const loadRegistry = useCallback(async () => {
        if (!config?.listEndpoint || menuKey !== 'documents') return;
        try {
            const params = new URLSearchParams({ per_page: '100' });
            if (search.trim()) params.set('search', search.trim());
            if (statusFilter) params.set('validation_status', statusFilter);
            const response = await api(`${config.listEndpoint}?${params.toString()}`);
            setRegistryRecords(response.documents || []);
        } catch (requestError) {
            toast.error(validationSummary(requestError));
            setRegistryRecords([]);
        }
    }, [config, menuKey, search, statusFilter, toast]);

    useEffect(() => {
        setForm(initialForm(menuKey, createMode));
        setSearch('');
        setStatusFilter('');
        load();
    }, [menuKey, load]); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        setForm(initialForm(menuKey, createMode));
    }, [createMode, menuKey]);

    useEffect(() => {
        if (menuKey !== 'documents') return undefined;
        if (!['records', 'exports'].includes(section)) return undefined;
        const timer = setTimeout(() => loadRegistry(), 250);
        return () => clearTimeout(timer);
    }, [menuKey, section, loadRegistry]);

    if (!config || !['documents', 'training', 'assets'].includes(menuKey)) {
        return <Navigate to="/dashboard" replace />;
    }

    if (!SECTIONS.includes(section) || !availableSections.includes(section)) {
        return <Navigate to={`/modules/${menuKey}/overview`} replace />;
    }

    const summary = data?.summary || {};
    const statistics = data?.statistics || {};
    const summaryRecords = Array.isArray(data?.[config.collection]) ? data[config.collection] : [];
    const records = menuKey === 'documents' ? registryRecords : summaryRecords;
    const secondary = config.secondaryCollection && Array.isArray(data?.[config.secondaryCollection])
        ? data[config.secondaryCollection]
        : [];

    const filteredRecords = menuKey === 'documents'
        ? records
        : records.filter((item) => {
            const needle = search.trim().toLowerCase();
            if (!needle) return true;
            return JSON.stringify(item).toLowerCase().includes(needle);
        });

    async function submitCreate(event) {
        event.preventDefault();
        setSubmitting(true);
        try {
            if (menuKey === 'documents' && createMode === 'document') {
                const body = new FormData();
                Object.entries(form).forEach(([key, value]) => {
                    if (key === 'file') {
                        if (value) body.append('file', value);
                        return;
                    }
                    if (value !== null && value !== undefined && value !== '') body.append(key, value);
                });
                await apiForm(config.documentPath, body);
                toast.success('Document depose.');
            } else {
                const payload = { ...form };
                Object.keys(payload).forEach((key) => {
                    if (payload[key] === '') payload[key] = null;
                });
                if (menuKey === 'training' && payload.target_participants != null) {
                    payload.target_participants = Number(payload.target_participants) || null;
                }
                if (menuKey === 'assets') {
                    ['purchase_value', 'current_value'].forEach((key) => {
                        if (payload[key] != null) payload[key] = Number(payload[key]) || null;
                    });
                }
                await api(config.createPath, { method: 'POST', body: payload });
                toast.success(`${config.createLabel} cree.`);
            }
            await load();
            navigate(`/modules/${menuKey}/records`);
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        } finally {
            setSubmitting(false);
        }
    }

    function openExport(format) {
        window.open(`/api/v1/exports/${config.exportModule}/${format}`, '_blank', 'noopener,noreferrer');
    }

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
            const body = { ...payload };
            if (menuKey === 'training' && body.target_participants != null) {
                body.target_participants = Number(body.target_participants) || null;
            }
            if (menuKey === 'assets') {
                ['purchase_value', 'current_value'].forEach((key) => {
                    if (body[key] != null) body[key] = Number(body[key]) || null;
                });
            }
            const response = await api(crud.updatePath(detail.id), { method: 'PUT', body });
            const updated = response.record || response.session || response.asset || response.document || { ...detail, ...body };
            setDetail(updated);
            setEditing(false);
            toast.success('Enregistrement mis a jour.');
            await load();
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        } finally {
            setSubmitting(false);
        }
    }

    async function deleteRecord(item) {
        if (!canDelete) {
            toast.info('Suppression non autorisee.');
            return;
        }
        if (!window.confirm(`Confirmer la suppression de « ${recordTitle(menuKey, item)} » ?`)) return;

        try {
            const response = await api(crud.deletePath(item.id), { method: 'DELETE' });
            toast.success(response.message || 'Enregistrement supprime.');
            if (detail?.id === item.id) {
                setDetail(null);
                setEditing(false);
            }
            await load();
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        }
    }

    function downloadDocument(item) {
        if (menuKey !== 'documents' || !item?.id) return;
        window.open(`/api/v1/documents/${item.id}/download`, '_blank', 'noopener,noreferrer');
    }

    async function validateDocument(item, decision, comments = '') {
        if (menuKey !== 'documents' || !item?.id || !canApprove) return;
        setValidating(true);
        try {
            const response = await api(`/v1/documents/${item.id}/validate`, {
                method: 'POST',
                body: { decision, comments: comments || null },
            });
            const updated = response.document || { ...item, validation_status: decision };
            setDetail(updated);
            toast.success(decision === 'validated' ? 'Document valide.' : decision === 'rejected' ? 'Document rejete.' : 'Document archive.');
            await load();
            if (['records', 'exports'].includes(section)) await loadRegistry();
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        } finally {
            setValidating(false);
        }
    }

    return (
        <ResourceShell
            config={config}
            auth={auth}
            section={section}
            stats={summary}
            metaRight={(
                <>
                    <span className="role-chip">{filteredRecords.length} registre</span>
                    <small>{secondary.length} element(s) associe(s)</small>
                </>
            )}
        >
            {error && <p className="form-error" role="alert">{error}</p>}
            {loading && <p className="loading">Chargement {config.label}...</p>}

            {!loading && section === 'overview' && (
                <>
                    <ResourceActionGrid
                        config={config}
                        auth={auth}
                        counts={{ records: summary.documents_total || summaryRecords.length || 0 }}
                    />

                    {menuKey === 'documents' && (
                        <>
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
                                        <small>Prioriser les pieces en attente.</small>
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

                    {secondary.length > 0 && (
                        <section className="resource-side-strip">
                            <strong>{menuKey === 'documents' ? 'Dossiers' : config.secondaryCollection}</strong>
                            <div className="resource-chip-row">
                                {secondary.slice(0, 8).map((item) => (
                                    <span key={item.id}>{item.name || item.full_name || item.title || `#${item.id}`}</span>
                                ))}
                            </div>
                        </section>
                    )}
                </>
            )}

            {!loading && (section === 'records' || section === 'exports') && (
                <section className="admin-directory-card">
                    <div className="admin-directory-head">
                        <div>
                            <strong>{section === 'exports' ? `Exports ${config.label}` : `Registre ${config.label}`}</strong>
                            <small>{filteredRecords.length} resultat(s)</small>
                        </div>
                        <div className="table-header-actions">
                            {section === 'exports' && can(auth, menuKey, 'export') && (
                                <>
                                    <button className="ghost-button button-sm" type="button" onClick={() => openExport('pdf')}>PDF</button>
                                    <button className="primary-button button-sm" type="button" onClick={() => openExport('excel')}>Excel</button>
                                </>
                            )}
                            {section === 'records' && can(auth, menuKey, 'create') && (
                                <Link className="primary-button button-sm" to={`/modules/${menuKey}/create`}>Creer</Link>
                            )}
                        </div>
                    </div>

                    <div className="roles-toolbar" style={{ margin: 16, boxShadow: 'none' }}>
                        <div className="roles-search">
                            <label htmlFor={`${menuKey}-search`}>Rechercher</label>
                            <input
                                id={`${menuKey}-search`}
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder={`Filtrer les ${config.recordLabel}s...`}
                            />
                        </div>
                        {menuKey === 'documents' && (
                            <div className="roles-search">
                                <label htmlFor="documents-status-filter">Validation</label>
                                <select
                                    id="documents-status-filter"
                                    value={statusFilter}
                                    onChange={(e) => setStatusFilter(e.target.value)}
                                >
                                    <option value="">Tous</option>
                                    <option value="pending">En attente</option>
                                    <option value="validated">Valides</option>
                                    <option value="rejected">Rejetes</option>
                                    <option value="archived">Archives</option>
                                </select>
                            </div>
                        )}
                    </div>

                    {filteredRecords.length === 0 ? (
                        <ResourceEmpty
                            title={`Aucun ${config.recordLabel}`}
                            text="Creez une premiere entree pour alimenter le registre."
                            actionTo={can(auth, menuKey, 'create') ? `/modules/${menuKey}/create` : null}
                            actionLabel={config.createLabel}
                        />
                    ) : (
                        <div className="admin-directory-list">
                            {filteredRecords.map((item) => {
                                const meta = recordMeta(menuKey, item);
                                return (
                                    <article className="admin-person-row resource-record-row has-actions" key={item.id}>
                                        <div className="admin-person-identity">
                                            <b className={`tone-${config.accent === 'green' ? 'agent' : 'manager'}`}>
                                                {(recordTitle(menuKey, item) || 'R').slice(0, 2).toUpperCase()}
                                            </b>
                                            <div>
                                                <strong>{recordTitle(menuKey, item)}</strong>
                                                <small>{meta.primary}</small>
                                            </div>
                                        </div>
                                        <div className="admin-person-meta">
                                            <span>{meta.secondary}</span>
                                            <small>Contexte</small>
                                        </div>
                                        <div className="admin-person-meta">
                                            <span>{formatDate(meta.when)}</span>
                                            <small>Date</small>
                                        </div>
                                        <div className="admin-person-status">
                                            <i className={`status-pill ${statusTone(meta.status)}`}>{meta.status}</i>
                                        </div>
                                        <div className="table-actions registry-row-actions">
                                            <button className="ghost-button button-sm" type="button" onClick={() => openRecord(item, false)}>Voir</button>
                                            {menuKey === 'documents' && (
                                                <button className="ghost-button button-sm" type="button" onClick={() => downloadDocument(item)}>Telecharger</button>
                                            )}
                                            {menuKey === 'documents' && canApprove && item.validation_status === 'pending' && (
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
                                );
                            })}
                        </div>
                    )}
                </section>
            )}

            {!loading && section === 'create' && can(auth, menuKey, 'create') && (
                <form className="admin-create-page" onSubmit={submitCreate}>
                    {menuKey === 'documents' && (
                        <div className="roles-domain-tabs" style={{ marginBottom: 4 }}>
                            {(config.createModes || []).map((mode) => (
                                <button
                                    key={mode.key}
                                    type="button"
                                    className={createMode === mode.key ? 'active' : undefined}
                                    onClick={() => setCreateMode(mode.key)}
                                >
                                    {mode.label}
                                </button>
                            ))}
                        </div>
                    )}

                    <section className="admin-form-card">
                        <div className="admin-form-section">
                            <div className="admin-form-section-head">
                                <strong>
                                    {menuKey === 'documents'
                                        ? (createMode === 'document' ? 'Deposer un document' : 'Creer un dossier')
                                        : config.createLabel}
                                </strong>
                                <small>
                                    {menuKey === 'documents' && createMode === 'document'
                                        ? 'Depot fichier avec confidentialite et classement.'
                                        : `Saisie guidee pour ${config.label.toLowerCase()}.`}
                                </small>
                            </div>
                            <div className="admin-form-grid">
                                {menuKey === 'documents' && createMode === 'folder' && (
                                    <>
                                        <label htmlFor="doc-name">Nom du dossier
                                            <input id="doc-name" value={form.name || ''} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
                                        </label>
                                        <label htmlFor="doc-module">Module
                                            <input id="doc-module" value={form.module_key || ''} onChange={(e) => setForm({ ...form, module_key: e.target.value })} />
                                        </label>
                                        <label htmlFor="doc-location">Localisation
                                            <select id="doc-location" value={form.location_id || ''} onChange={(e) => setForm({ ...form, location_id: e.target.value })}>
                                                <option value="">Global</option>
                                                {locations.map((location) => <option key={location.id} value={location.id}>{location.name}</option>)}
                                            </select>
                                        </label>
                                        <label htmlFor="doc-desc" className="span-2">Description
                                            <textarea id="doc-desc" value={form.description || ''} onChange={(e) => setForm({ ...form, description: e.target.value })} />
                                        </label>
                                    </>
                                )}

                                {menuKey === 'documents' && createMode === 'document' && (
                                    <>
                                        <label htmlFor="file-title">Titre
                                            <input id="file-title" value={form.title || ''} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
                                        </label>
                                        <label htmlFor="file-type">Type
                                            <select id="file-type" value={form.document_type || 'rapport'} onChange={(e) => setForm({ ...form, document_type: e.target.value })} required>
                                                <option value="rapport">Rapport</option>
                                                <option value="contrat">Contrat</option>
                                                <option value="politique">Politique</option>
                                                <option value="preuve">Preuve / piece</option>
                                                <option value="financier">Document financier</option>
                                                <option value="rh">RH</option>
                                                <option value="autre">Autre</option>
                                            </select>
                                        </label>
                                        <label htmlFor="file-conf">Confidentialite
                                            <select id="file-conf" value={form.confidentiality || 'internal'} onChange={(e) => setForm({ ...form, confidentiality: e.target.value })} required>
                                                <option value="public">Public</option>
                                                <option value="internal">Interne</option>
                                                <option value="confidential">Confidentiel</option>
                                                <option value="restricted">Restreint</option>
                                            </select>
                                        </label>
                                        <label htmlFor="file-folder">Dossier
                                            <select id="file-folder" value={form.document_folder_id || ''} onChange={(e) => setForm({ ...form, document_folder_id: e.target.value })}>
                                                <option value="">Aucun</option>
                                                {secondary.map((folder) => <option key={folder.id} value={folder.id}>{folder.name}</option>)}
                                            </select>
                                        </label>
                                        <label htmlFor="file-location">Localisation
                                            <select id="file-location" value={form.location_id || ''} onChange={(e) => setForm({ ...form, location_id: e.target.value })}>
                                                <option value="">Global</option>
                                                {locations.map((location) => <option key={location.id} value={location.id}>{location.name}</option>)}
                                            </select>
                                        </label>
                                        <label htmlFor="file-expires">Expiration
                                            <input id="file-expires" type="date" value={form.expires_at || ''} onChange={(e) => setForm({ ...form, expires_at: e.target.value })} />
                                        </label>
                                        <label htmlFor="file-upload" className="span-2">Fichier
                                            <input id="file-upload" type="file" onChange={(e) => setForm({ ...form, file: e.target.files?.[0] || null })} required />
                                        </label>
                                    </>
                                )}

                                {menuKey === 'training' && (
                                    <>
                                        <label htmlFor="tr-title">Titre
                                            <input id="tr-title" value={form.title || ''} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
                                        </label>
                                        <label htmlFor="tr-topic">Theme
                                            <input id="tr-topic" value={form.topic || ''} onChange={(e) => setForm({ ...form, topic: e.target.value })} />
                                        </label>
                                        <label htmlFor="tr-facilitator">Facilitateur
                                            <input id="tr-facilitator" value={form.facilitator || ''} onChange={(e) => setForm({ ...form, facilitator: e.target.value })} />
                                        </label>
                                        <label htmlFor="tr-venue">Lieu
                                            <input id="tr-venue" value={form.venue || ''} onChange={(e) => setForm({ ...form, venue: e.target.value })} />
                                        </label>
                                        <label htmlFor="tr-status">Statut
                                            <select id="tr-status" value={form.status || 'planned'} onChange={(e) => setForm({ ...form, status: e.target.value })} required>
                                                <option value="planned">Planifiee</option>
                                                <option value="ongoing">En cours</option>
                                                <option value="completed">Terminee</option>
                                                <option value="cancelled">Annulee</option>
                                            </select>
                                        </label>
                                        <label htmlFor="tr-target">Participants cibles
                                            <input id="tr-target" type="number" min="0" value={form.target_participants || ''} onChange={(e) => setForm({ ...form, target_participants: e.target.value })} />
                                        </label>
                                        <label htmlFor="tr-start">Debut
                                            <input id="tr-start" type="datetime-local" value={form.starts_at || ''} onChange={(e) => setForm({ ...form, starts_at: e.target.value })} />
                                        </label>
                                        <label htmlFor="tr-end">Fin
                                            <input id="tr-end" type="datetime-local" value={form.ends_at || ''} onChange={(e) => setForm({ ...form, ends_at: e.target.value })} />
                                        </label>
                                        <label htmlFor="tr-location">Localisation
                                            <select id="tr-location" value={form.location_id || ''} onChange={(e) => setForm({ ...form, location_id: e.target.value })}>
                                                <option value="">Global</option>
                                                {locations.map((location) => <option key={location.id} value={location.id}>{location.name}</option>)}
                                            </select>
                                        </label>
                                        <label htmlFor="tr-project">Projet
                                            <select id="tr-project" value={form.project_id || ''} onChange={(e) => setForm({ ...form, project_id: e.target.value })}>
                                                <option value="">Aucun</option>
                                                {projects.map((project) => <option key={project.id} value={project.id}>{project.title}</option>)}
                                            </select>
                                        </label>
                                    </>
                                )}

                                {menuKey === 'assets' && (
                                    <>
                                        <label htmlFor="as-name">Nom
                                            <input id="as-name" value={form.name || ''} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
                                        </label>
                                        <label htmlFor="as-category">Categorie
                                            <input id="as-category" value={form.category || ''} onChange={(e) => setForm({ ...form, category: e.target.value })} />
                                        </label>
                                        <label htmlFor="as-serial">Numero de serie
                                            <input id="as-serial" value={form.serial_number || ''} onChange={(e) => setForm({ ...form, serial_number: e.target.value })} />
                                        </label>
                                        <label htmlFor="as-currency">Devise
                                            <select id="as-currency" value={form.currency || 'USD'} onChange={(e) => setForm({ ...form, currency: e.target.value })} required>
                                                <option value="USD">USD</option>
                                                <option value="CDF">CDF</option>
                                            </select>
                                        </label>
                                        <label htmlFor="as-condition">Etat
                                            <select id="as-condition" value={form.condition || 'good'} onChange={(e) => setForm({ ...form, condition: e.target.value })} required>
                                                <option value="new">Neuf</option>
                                                <option value="good">Bon</option>
                                                <option value="fair">Correct</option>
                                                <option value="poor">Mauvais</option>
                                                <option value="damaged">Endommage</option>
                                            </select>
                                        </label>
                                        <label htmlFor="as-status">Statut
                                            <select id="as-status" value={form.status || 'available'} onChange={(e) => setForm({ ...form, status: e.target.value })} required>
                                                <option value="available">Disponible</option>
                                                <option value="assigned">Affecte</option>
                                                <option value="maintenance">Maintenance</option>
                                                <option value="retired">Reforme</option>
                                                <option value="lost">Perdu</option>
                                            </select>
                                        </label>
                                        <label htmlFor="as-purchase-date">Date d'achat
                                            <input id="as-purchase-date" type="date" value={form.purchase_date || ''} onChange={(e) => setForm({ ...form, purchase_date: e.target.value })} />
                                        </label>
                                        <label htmlFor="as-purchase-value">Valeur d'achat
                                            <input id="as-purchase-value" type="number" step="0.01" value={form.purchase_value || ''} onChange={(e) => setForm({ ...form, purchase_value: e.target.value })} />
                                        </label>
                                        <label htmlFor="as-current-value">Valeur actuelle
                                            <input id="as-current-value" type="number" step="0.01" value={form.current_value || ''} onChange={(e) => setForm({ ...form, current_value: e.target.value })} />
                                        </label>
                                        <label htmlFor="as-location">Localisation
                                            <select id="as-location" value={form.location_id || ''} onChange={(e) => setForm({ ...form, location_id: e.target.value })}>
                                                <option value="">Global</option>
                                                {locations.map((location) => <option key={location.id} value={location.id}>{location.name}</option>)}
                                            </select>
                                        </label>
                                        <label htmlFor="as-project">Projet
                                            <select id="as-project" value={form.project_id || ''} onChange={(e) => setForm({ ...form, project_id: e.target.value })}>
                                                <option value="">Aucun</option>
                                                {projects.map((project) => <option key={project.id} value={project.id}>{project.title}</option>)}
                                            </select>
                                        </label>
                                    </>
                                )}
                            </div>
                        </div>
                    </section>

                    <div className="roles-savebar dirty">
                        <div>
                            <strong>Pret a enregistrer</strong>
                            <small>{config.label} · {createMode === 'document' ? 'Depot document' : config.createLabel}</small>
                        </div>
                        <div className="roles-savebar-actions">
                            <Button type="button" variant="ghost" onClick={() => navigate(`/modules/${menuKey}/records`)} disabled={submitting}>Annuler</Button>
                            <Button loading={submitting}>Enregistrer</Button>
                        </div>
                    </div>
                </form>
            )}

            <RegistryDrawer
                open={Boolean(detail)}
                record={detail}
                editing={editing}
                fields={EDIT_FIELDS[menuKey] || []}
                locations={locations}
                projects={projects}
                canEdit={canUpdate}
                canApprove={canApprove}
                submitting={submitting}
                validating={validating}
                onClose={() => { setDetail(null); setEditing(false); }}
                onEdit={() => setEditing(true)}
                onCancelEdit={() => setEditing(false)}
                onSave={saveRecord}
                onDownload={menuKey === 'documents' ? downloadDocument : undefined}
                onValidate={menuKey === 'documents' ? validateDocument : undefined}
            />
        </ResourceShell>
    );
}
