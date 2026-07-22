import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { api, apiForm, validationSummary } from '../../api/client';
import { Button } from '../../components/ui/Button';
import { useToast } from '../../components/ui/ToastProvider';
import { useAuth } from '../../hooks/useAuth';
import { can } from '../../utils/permissions';
import { resolveResourceConfig } from './resourceConfigs';
import { ResourceActionGrid, ResourceEmpty, ResourceShell } from './ResourceShell';

const SECTIONS = ['overview', 'records', 'households', 'vulnerabilities', 'documents', 'consent', 'create', 'exports'];
const LIST_SECTIONS = ['records', 'vulnerabilities', 'consent', 'exports'];

function formatDate(value) {
    if (!value) return '—';
    return String(value).slice(0, 10);
}

function statusTone(value) {
    const text = String(value || '').toLowerCase();
    if (['granted', 'validated', 'active'].some((t) => text.includes(t))) return 'success';
    if (['refused', 'withdrawn', 'rejected'].some((t) => text.includes(t))) return 'danger';
    if (['pending', 'draft', 'submitted'].some((t) => text.includes(t))) return 'warning';
    return 'soft';
}

function fullName(item) {
    return `${item.first_name || ''} ${item.last_name || ''}`.trim() || item.unique_code || `BEN #${item.id}`;
}

function emptyBeneficiaryForm() {
    return {
        first_name: '',
        last_name: '',
        category: 'individual',
        gender: '',
        birth_date: '',
        phone: '',
        id_document_number: '',
        location_id: '',
        project_id: '',
        household_id: '',
        consent_status: 'pending',
        workflow_status: 'draft',
        gps_latitude: '',
        gps_longitude: '',
        vulnerability_category_ids: [],
    };
}

function emptyHouseholdForm() {
    return {
        head_name: '',
        location_id: '',
        size: '1',
        address: '',
        vulnerability_score: '0',
    };
}

function BeneficiaryDrawer({
    open,
    beneficiary,
    loading,
    categories,
    canEdit,
    canApprove,
    busy,
    onClose,
    onSave,
    onUploadDocument,
    onValidateDocument,
    onDownloadDocument,
}) {
    const [editing, setEditing] = useState(false);
    const [form, setForm] = useState(emptyBeneficiaryForm());
    const [docOpen, setDocOpen] = useState(false);
    const [docType, setDocType] = useState('piece_identite');
    const [docFile, setDocFile] = useState(null);

    useEffect(() => {
        if (!beneficiary) return;
        setEditing(false);
        setDocOpen(false);
        setForm({
            first_name: beneficiary.first_name || '',
            last_name: beneficiary.last_name || '',
            category: beneficiary.category || 'individual',
            gender: beneficiary.gender || '',
            birth_date: formatDate(beneficiary.birth_date) === '—' ? '' : formatDate(beneficiary.birth_date),
            phone: beneficiary.phone || '',
            id_document_number: beneficiary.id_document_number || '',
            location_id: beneficiary.location_id || '',
            project_id: beneficiary.project_id || '',
            household_id: beneficiary.household_id || '',
            consent_status: beneficiary.consent_status || 'pending',
            workflow_status: beneficiary.workflow_status || 'draft',
            gps_latitude: beneficiary.gps_latitude ?? '',
            gps_longitude: beneficiary.gps_longitude ?? '',
            vulnerability_category_ids: (beneficiary.vulnerabilities || []).map((v) => v.id),
        });
    }, [beneficiary?.id, open]);

    if (!open) return null;

    function toggleVuln(id) {
        const current = form.vulnerability_category_ids || [];
        const next = current.includes(id) ? current.filter((value) => value !== id) : [...current, id];
        setForm({ ...form, vulnerability_category_ids: next });
    }

    async function submitEdit(event) {
        event.preventDefault();
        await onSave({
            ...form,
            birth_date: form.birth_date || null,
            phone: form.phone || null,
            id_document_number: form.id_document_number || null,
            project_id: form.project_id || null,
            household_id: form.household_id || null,
            gender: form.gender || null,
            gps_latitude: form.gps_latitude === '' ? null : Number(form.gps_latitude),
            gps_longitude: form.gps_longitude === '' ? null : Number(form.gps_longitude),
        });
        setEditing(false);
    }

    async function submitDoc(event) {
        event.preventDefault();
        if (!docFile) return;
        await onUploadDocument(docType, docFile);
        setDocFile(null);
        setDocOpen(false);
    }

    return (
        <div className="drawer-backdrop" onClick={onClose} role="presentation">
            <aside className="record-drawer record-drawer-wide" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
                <div className="drawer-header">
                    <div>
                        <p className="eyebrow">{editing ? 'Edition beneficiaire' : 'Fiche beneficiaire'}</p>
                        <h3>{loading ? 'Chargement...' : fullName(beneficiary || {})}</h3>
                        {beneficiary?.unique_code && <small className="drawer-subtitle">{beneficiary.unique_code}</small>}
                    </div>
                    <div className="drawer-header-actions">
                        {!editing && canEdit && beneficiary && !loading && (
                            <Button type="button" variant="ghost" size="sm" onClick={() => setEditing(true)}>Modifier</Button>
                        )}
                        <Button type="button" variant="ghost" size="sm" onClick={onClose}>Fermer</Button>
                    </div>
                </div>

                {loading && <p className="loading">Chargement...</p>}

                {!loading && beneficiary && editing && (
                    <form className="drawer-edit-form" onSubmit={submitEdit}>
                        <div className="drawer-edit-grid">
                            <label>Prenom<input value={form.first_name} onChange={(e) => setForm({ ...form, first_name: e.target.value })} required /></label>
                            <label>Nom<input value={form.last_name} onChange={(e) => setForm({ ...form, last_name: e.target.value })} required /></label>
                            <label>Genre
                                <select value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })}>
                                    <option value="">—</option>
                                    <option value="F">Feminin</option>
                                    <option value="M">Masculin</option>
                                    <option value="Autre">Autre</option>
                                </select>
                            </label>
                            <label>Naissance<input type="date" value={form.birth_date} onChange={(e) => setForm({ ...form, birth_date: e.target.value })} /></label>
                            <label>Telephone<input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></label>
                            <label>Piece d'identite<input value={form.id_document_number} onChange={(e) => setForm({ ...form, id_document_number: e.target.value })} /></label>
                            <label>Consentement
                                <select value={form.consent_status} onChange={(e) => setForm({ ...form, consent_status: e.target.value })}>
                                    <option value="pending">En attente</option>
                                    <option value="granted">Accorde</option>
                                    <option value="refused">Refuse</option>
                                    <option value="withdrawn">Retire</option>
                                </select>
                            </label>
                            <label>Categorie
                                <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                                    <option value="individual">Individu</option>
                                    <option value="household">Menage</option>
                                    <option value="group">Groupe</option>
                                </select>
                            </label>
                            <div className="span-2">
                                <small style={{ fontWeight: 700 }}>Vulnerabilites</small>
                                <div className="resource-chip-row" style={{ marginTop: 8 }}>
                                    {categories.map((cat) => (
                                        <button key={cat.id} type="button" className="ghost-button button-sm" onClick={() => toggleVuln(cat.id)}>
                                            {form.vulnerability_category_ids.includes(cat.id) ? '✓ ' : ''}{cat.name}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </div>
                        <div className="drawer-actions">
                            <Button type="button" variant="ghost" onClick={() => setEditing(false)} disabled={busy}>Annuler</Button>
                            <Button loading={busy}>Enregistrer</Button>
                        </div>
                    </form>
                )}

                {!loading && beneficiary && !editing && (
                    <div className="drawer-body">
                        <div className="drawer-grid">
                            <div><small>Localisation</small><strong>{beneficiary.location?.name || '—'}</strong></div>
                            <div><small>Projet</small><strong>{beneficiary.project?.title || '—'}</strong></div>
                            <div><small>Consentement</small><strong>{beneficiary.consent_status}</strong></div>
                            <div><small>Categorie</small><strong>{beneficiary.category}</strong></div>
                            <div><small>Genre</small><strong>{beneficiary.gender || '—'}</strong></div>
                            <div><small>Naissance</small><strong>{formatDate(beneficiary.birth_date)}</strong></div>
                            <div><small>Telephone</small><strong>{beneficiary.phone || '—'}</strong></div>
                            <div><small>ID</small><strong>{beneficiary.id_document_number || '—'}</strong></div>
                        </div>

                        <section className="drawer-relation">
                            <div className="drawer-relation-head">
                                <h4>Vulnerabilites</h4>
                                <span>{beneficiary.vulnerabilities?.length || 0}</span>
                            </div>
                            {(beneficiary.vulnerabilities || []).length === 0 ? (
                                <p className="muted">Aucune categorie.</p>
                            ) : (
                                <ul>
                                    {(beneficiary.vulnerabilities || []).map((v) => <li key={v.id}>{v.name}</li>)}
                                </ul>
                            )}
                        </section>

                        <section className="drawer-relation">
                            <div className="drawer-relation-head">
                                <h4>Documents</h4>
                                <span>{beneficiary.documents?.length || 0}</span>
                            </div>
                            {canEdit && (
                                <div style={{ marginBottom: 10 }}>
                                    <Button type="button" size="sm" variant={docOpen ? 'ghost' : 'primary'} onClick={() => setDocOpen((v) => !v)}>
                                        {docOpen ? 'Fermer' : 'Ajouter un document'}
                                    </Button>
                                </div>
                            )}
                            {docOpen && (
                                <form className="hr-inline-form" onSubmit={submitDoc}>
                                    <label>Type
                                        <select value={docType} onChange={(e) => setDocType(e.target.value)}>
                                            <option value="piece_identite">Piece d'identite</option>
                                            <option value="consentement">Consentement</option>
                                            <option value="preuve">Preuve</option>
                                            <option value="autre">Autre</option>
                                        </select>
                                    </label>
                                    <label>Fichier
                                        <input type="file" accept=".pdf,.jpg,.jpeg,.png,.doc,.docx" onChange={(e) => setDocFile(e.target.files?.[0] || null)} required />
                                    </label>
                                    <div className="hr-inline-form-actions"><Button loading={busy}>Deposer</Button></div>
                                </form>
                            )}
                            {(beneficiary.documents || []).length === 0 ? (
                                <p className="muted">Aucun document.</p>
                            ) : (
                                <ul>
                                    {(beneficiary.documents || []).map((doc) => (
                                        <li key={doc.id}>
                                            {doc.document_type} · {doc.original_name || 'fichier'} · {doc.validation_status}
                                            {' '}
                                            <button type="button" className="linkish" onClick={() => onDownloadDocument(doc)}>Telecharger</button>
                                            {canApprove && doc.validation_status === 'pending' && (
                                                <>
                                                    {' · '}
                                                    <button type="button" className="linkish" onClick={() => onValidateDocument(doc, 'validated')}>Valider</button>
                                                    {' · '}
                                                    <button type="button" className="linkish" onClick={() => onValidateDocument(doc, 'rejected')}>Rejeter</button>
                                                </>
                                            )}
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </section>
                    </div>
                )}
            </aside>
        </div>
    );
}

export default function BeneficiariesPage() {
    const { section = 'overview' } = useParams();
    const config = resolveResourceConfig('beneficiaries');
    const { auth } = useAuth();
    const toast = useToast();
    const navigate = useNavigate();

    const [overview, setOverview] = useState(null);
    const [locations, setLocations] = useState([]);
    const [projects, setProjects] = useState([]);
    const [households, setHouseholds] = useState([]);
    const [records, setRecords] = useState([]);
    const [documents, setDocuments] = useState([]);
    const [categories, setCategories] = useState([]);
    const [loading, setLoading] = useState(true);
    const [loadingList, setLoadingList] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState('');
    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState('');
    const [createMode, setCreateMode] = useState('beneficiary');
    const [form, setForm] = useState(emptyBeneficiaryForm);
    const [householdForm, setHouseholdForm] = useState(emptyHouseholdForm);
    const [detail, setDetail] = useState(null);
    const [detailLoading, setDetailLoading] = useState(false);

    const canCreate = can(auth, 'beneficiaries', 'create');
    const canUpdate = can(auth, 'beneficiaries', 'update');
    const canDelete = can(auth, 'beneficiaries', 'delete');
    const canApprove = can(auth, 'beneficiaries', 'approve');

    const availableSections = useMemo(() => {
        const items = ['overview', 'records', 'households', 'vulnerabilities', 'documents', 'consent'];
        if (canCreate) items.push('create');
        if (can(auth, 'beneficiaries', 'export')) items.push('exports');
        return items;
    }, [auth, canCreate]);

    const loadOverview = useCallback(async () => {
        setLoading(true);
        setError('');
        try {
            const [summary, locationResponse, projectResponse, householdsResponse] = await Promise.all([
                api('/v1/beneficiaries/summary'),
                api('/locations').catch(() => ({ locations: [] })),
                api('/v1/projects?per_page=100').catch(() => ({ projects: [] })),
                api('/v1/beneficiaries/households?per_page=100').catch(() => ({ households: [] })),
            ]);
            setOverview(summary);
            setLocations(locationResponse.locations || []);
            setProjects(projectResponse.projects || []);
            setHouseholds(householdsResponse.households || []);
            setCategories(summary.vulnerability_categories || []);
        } catch (requestError) {
            setError(validationSummary(requestError));
        } finally {
            setLoading(false);
        }
    }, []);

    const loadRecords = useCallback(async (opts = {}) => {
        setLoadingList(true);
        try {
            const params = new URLSearchParams({ per_page: '50' });
            if (search.trim()) params.set('search', search.trim());
            if (opts.consent || statusFilter) params.set('consent_status', opts.consent || statusFilter);
            if (opts.withVulnerabilities) params.set('with_vulnerabilities', '1');
            const response = await api(`/v1/beneficiaries?${params}`);
            setRecords(response.beneficiaries || []);
            if (response.vulnerability_categories) setCategories(response.vulnerability_categories);
        } catch (requestError) {
            toast.error(validationSummary(requestError));
            setRecords([]);
        } finally {
            setLoadingList(false);
        }
    }, [search, statusFilter, toast]);

    const loadHouseholds = useCallback(async () => {
        setLoadingList(true);
        try {
            const params = new URLSearchParams({ per_page: '50' });
            if (search.trim()) params.set('search', search.trim());
            const response = await api(`/v1/beneficiaries/households?${params}`);
            setHouseholds(response.households || []);
        } catch (requestError) {
            toast.error(validationSummary(requestError));
            setHouseholds([]);
        } finally {
            setLoadingList(false);
        }
    }, [search, toast]);

    const loadDocuments = useCallback(async () => {
        setLoadingList(true);
        try {
            const params = new URLSearchParams({ per_page: '50', validation_status: statusFilter || 'pending' });
            if (search.trim()) params.set('search', search.trim());
            const response = await api(`/v1/beneficiaries/documents?${params}`);
            setDocuments(response.documents || []);
        } catch (requestError) {
            toast.error(validationSummary(requestError));
            setDocuments([]);
        } finally {
            setLoadingList(false);
        }
    }, [search, statusFilter, toast]);

    useEffect(() => { loadOverview(); }, [loadOverview]);
    useEffect(() => { setSearch(''); setStatusFilter(''); }, [section]);

    useEffect(() => {
        if (![...LIST_SECTIONS, 'households', 'documents', 'create'].includes(section)) return undefined;
        const timer = setTimeout(() => {
            if (section === 'records' || section === 'exports') loadRecords();
            else if (section === 'consent') loadRecords({ consent: statusFilter || 'pending' });
            else if (section === 'vulnerabilities') loadRecords({ withVulnerabilities: true });
            else if (section === 'households' || section === 'create') loadHouseholds();
            else if (section === 'documents') loadDocuments();
        }, 250);
        return () => clearTimeout(timer);
    }, [section, search, statusFilter, loadRecords, loadHouseholds, loadDocuments]);

    if (!SECTIONS.includes(section) || !availableSections.includes(section)) {
        return <Navigate to="/modules/beneficiaries/overview" replace />;
    }

    const summary = overview?.summary || {};
    const statistics = overview?.statistics || {};

    async function openRecord(item) {
        setDetailLoading(true);
        setDetail(item);
        try {
            const response = await api(`/v1/beneficiaries/${item.id}`);
            setDetail(response.beneficiary || item);
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        } finally {
            setDetailLoading(false);
        }
    }

    async function saveRecord(payload) {
        if (!detail?.id) return;
        setSubmitting(true);
        try {
            const response = await api(`/v1/beneficiaries/${detail.id}`, { method: 'PUT', body: payload });
            setDetail(response.beneficiary || { ...detail, ...payload });
            toast.success('Beneficiaire mis a jour.');
            await loadOverview();
            if (LIST_SECTIONS.includes(section) || section === 'consent' || section === 'vulnerabilities') {
                await loadRecords(section === 'vulnerabilities' ? { withVulnerabilities: true } : section === 'consent' ? { consent: statusFilter || 'pending' } : {});
            }
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        } finally {
            setSubmitting(false);
        }
    }

    async function deleteRecord(item) {
        if (!canDelete) return;
        if (!window.confirm(`Supprimer « ${fullName(item)} » ?`)) return;
        try {
            await api(`/v1/beneficiaries/${item.id}`, { method: 'DELETE' });
            toast.success('Beneficiaire supprime.');
            if (detail?.id === item.id) setDetail(null);
            await loadOverview();
            await loadRecords();
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        }
    }

    async function uploadDocument(documentType, file) {
        if (!detail?.id) return;
        setSubmitting(true);
        try {
            const body = new FormData();
            body.append('document_type', documentType);
            body.append('file', file);
            await apiForm(`/v1/beneficiaries/${detail.id}/documents`, body);
            toast.success('Document depose.');
            await openRecord(detail);
            await loadOverview();
            if (section === 'documents') await loadDocuments();
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        } finally {
            setSubmitting(false);
        }
    }

    async function validateDocument(doc, validation_status) {
        if (!canApprove) return;
        setSubmitting(true);
        try {
            await api(`/v1/beneficiary-documents/${doc.id}/validate`, { method: 'POST', body: { validation_status } });
            toast.success(validation_status === 'validated' ? 'Document valide.' : 'Document rejete.');
            if (detail?.id) await openRecord(detail);
            await loadOverview();
            if (section === 'documents') await loadDocuments();
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        } finally {
            setSubmitting(false);
        }
    }

    function downloadDocument(doc) {
        window.open(`/api/v1/beneficiary-documents/${doc.id}/download`, '_blank', 'noopener,noreferrer');
    }

    async function updateConsent(item, consent_status) {
        if (!canUpdate) return;
        setSubmitting(true);
        try {
            await api(`/v1/beneficiaries/${item.id}`, {
                method: 'PUT',
                body: {
                    first_name: item.first_name,
                    last_name: item.last_name,
                    category: item.category,
                    location_id: item.location_id,
                    consent_status,
                    workflow_status: item.workflow_status || 'draft',
                    project_id: item.project_id || null,
                    vulnerability_category_ids: (item.vulnerabilities || []).map((v) => v.id),
                },
            });
            toast.success('Consentement mis a jour.');
            await loadOverview();
            await loadRecords({ consent: statusFilter || 'pending' });
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        } finally {
            setSubmitting(false);
        }
    }

    async function submitBeneficiary(event) {
        event.preventDefault();
        setSubmitting(true);
        try {
            const payload = {
                ...form,
                birth_date: form.birth_date || null,
                phone: form.phone || null,
                id_document_number: form.id_document_number || null,
                project_id: form.project_id || null,
                household_id: form.household_id || null,
                gender: form.gender || null,
                gps_latitude: form.gps_latitude === '' ? null : Number(form.gps_latitude),
                gps_longitude: form.gps_longitude === '' ? null : Number(form.gps_longitude),
            };
            await api('/v1/beneficiaries', { method: 'POST', body: payload });
            toast.success('Beneficiaire cree.');
            setForm(emptyBeneficiaryForm());
            await loadOverview();
            navigate('/modules/beneficiaries/records');
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        } finally {
            setSubmitting(false);
        }
    }

    async function submitHousehold(event) {
        event.preventDefault();
        setSubmitting(true);
        try {
            await api('/v1/beneficiaries/households', {
                method: 'POST',
                body: {
                    ...householdForm,
                    size: Number(householdForm.size || 1),
                    vulnerability_score: Number(householdForm.vulnerability_score || 0),
                    address: householdForm.address || null,
                },
            });
            toast.success('Menage cree.');
            setHouseholdForm(emptyHouseholdForm());
            await loadOverview();
            navigate('/modules/beneficiaries/households');
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        } finally {
            setSubmitting(false);
        }
    }

    function toggleVuln(id) {
        const current = form.vulnerability_category_ids || [];
        const next = current.includes(id) ? current.filter((value) => value !== id) : [...current, id];
        setForm({ ...form, vulnerability_category_ids: next });
    }

    function openExport(format) {
        window.open(`/api/v1/exports/beneficiaries/${format}`, '_blank', 'noopener,noreferrer');
    }

    const listTitle = {
        records: 'Registre beneficiaires',
        exports: 'Exports beneficiaires',
        consent: 'Suivi consentement',
        vulnerabilities: 'Beneficiaires vulnerables',
    }[section] || 'Registre';

    return (
        <ResourceShell
            config={config}
            auth={auth}
            section={section}
            stats={summary}
            metaRight={(
                <>
                    <span className="role-chip">{summary.beneficiaries_total ?? 0} total</span>
                    <small>{summary.consent_pending ?? 0} consent. en attente</small>
                </>
            )}
        >
            {error && <p className="form-error" role="alert">{error}</p>}
            {(loading || loadingList) && <p className="loading">Chargement Beneficiaires...</p>}

            {!loading && section === 'overview' && (
                <>
                    <ResourceActionGrid
                        config={config}
                        auth={auth}
                        counts={{
                            records: summary.beneficiaries_total || 0,
                            households: summary.households_total || 0,
                            pendingConsent: summary.consent_pending || 0,
                            pendingDocs: summary.pending_documents || 0,
                            vulnerable: summary.with_vulnerabilities || 0,
                        }}
                    />
                    <section className="hr-alert-grid" aria-label="Alertes beneficiaires">
                        <article>
                            <strong>{summary.beneficiaries_total ?? 0}</strong>
                            <span>Beneficiaires enregistres</span>
                        </article>
                        <article className="tone-success">
                            <strong>{summary.consent_granted ?? 0}</strong>
                            <span>Consentements accordes</span>
                        </article>
                        <article className={(summary.consent_pending || 0) > 0 ? 'tone-warning' : undefined}>
                            <strong>{summary.consent_pending ?? 0}</strong>
                            <span>Consentements en attente</span>
                        </article>
                        <article className={(summary.pending_documents || 0) > 0 ? 'tone-warning' : undefined}>
                            <strong>{summary.pending_documents ?? 0}</strong>
                            <span>Documents a valider</span>
                        </article>
                        <article className={(summary.with_vulnerabilities || 0) > 0 ? 'tone-warning' : undefined}>
                            <strong>{summary.with_vulnerabilities ?? 0}</strong>
                            <span>Avec vulnerabilites</span>
                        </article>
                        <article>
                            <strong>{summary.households_total ?? 0}</strong>
                            <span>Menages</span>
                        </article>
                    </section>

                    {Array.isArray(statistics.pending_consent) && statistics.pending_consent.length > 0 && (
                        <section className="admin-directory-card hr-overview-list">
                            <div className="admin-form-section-head">
                                <strong>Consentements a traiter</strong>
                                <small><Link to="/modules/beneficiaries/consent">Ouvrir Consentement</Link></small>
                            </div>
                            <ul>
                                {statistics.pending_consent.slice(0, 8).map((item) => (
                                    <li key={item.id}>
                                        <button type="button" className="linkish" onClick={() => openRecord(item)}>{fullName(item)}</button>
                                        <span>{item.location?.name || '—'} · {item.project?.title || 'Sans projet'}</span>
                                    </li>
                                ))}
                            </ul>
                        </section>
                    )}
                </>
            )}

            {!loading && !loadingList && LIST_SECTIONS.includes(section) && (
                <section className="admin-directory-card">
                    <div className="admin-directory-head">
                        <div>
                            <strong>{listTitle}</strong>
                            <small>{records.length} resultat(s)</small>
                        </div>
                        <div className="table-header-actions">
                            {section === 'exports' && can(auth, 'beneficiaries', 'export') && (
                                <>
                                    <button className="ghost-button button-sm" type="button" onClick={() => openExport('pdf')}>PDF</button>
                                    <button className="primary-button button-sm" type="button" onClick={() => openExport('excel')}>Excel</button>
                                </>
                            )}
                            {section === 'records' && canCreate && (
                                <Link className="primary-button button-sm" to="/modules/beneficiaries/create">Nouveau</Link>
                            )}
                        </div>
                    </div>
                    <div className="roles-toolbar" style={{ margin: 16, boxShadow: 'none' }}>
                        <div className="roles-search">
                            <label htmlFor="ben-search">Rechercher</label>
                            <input id="ben-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Nom, code, telephone..." />
                        </div>
                        {(section === 'records' || section === 'consent') && (
                            <div className="roles-search">
                                <label htmlFor="ben-consent">Consentement</label>
                                <select id="ben-consent" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                                    {section === 'consent' ? (
                                        <>
                                            <option value="">En attente</option>
                                            <option value="pending">En attente</option>
                                            <option value="granted">Accordes</option>
                                            <option value="refused">Refuses</option>
                                            <option value="withdrawn">Retires</option>
                                        </>
                                    ) : (
                                        <>
                                            <option value="">Tous</option>
                                            <option value="pending">En attente</option>
                                            <option value="granted">Accordes</option>
                                            <option value="refused">Refuses</option>
                                            <option value="withdrawn">Retires</option>
                                        </>
                                    )}
                                </select>
                            </div>
                        )}
                    </div>
                    {records.length === 0 ? (
                        <ResourceEmpty title="Aucun beneficiaire" text="Enregistrez un premier beneficiaire." actionTo={canCreate ? '/modules/beneficiaries/create' : null} actionLabel="Creer" />
                    ) : (
                        <div className="admin-directory-list">
                            {records.map((item) => (
                                <article className="admin-person-row resource-record-row has-actions" key={item.id}>
                                    <div className="admin-person-identity">
                                        <b className="tone-manager">BE</b>
                                        <div>
                                            <strong>{fullName(item)}</strong>
                                            <small>{item.unique_code} · {item.location?.name || '—'}</small>
                                        </div>
                                    </div>
                                    <div className="admin-person-meta">
                                        <span>{item.project?.title || 'Sans projet'}</span>
                                        <small>{item.category}</small>
                                    </div>
                                    <div className="admin-person-meta">
                                        <span>{item.vulnerabilities_count ?? item.vulnerabilities?.length ?? 0} vuln.</span>
                                        <small>{item.documents_count ?? item.documents?.length ?? 0} docs</small>
                                    </div>
                                    <div className="admin-person-status">
                                        <i className={`status-pill ${statusTone(item.consent_status)}`}>{item.consent_status}</i>
                                    </div>
                                    <div className="table-actions registry-row-actions">
                                        <button type="button" className="ghost-button button-sm" onClick={() => openRecord(item)}>Voir</button>
                                        {section === 'consent' && canUpdate && item.consent_status === 'pending' && (
                                            <>
                                                <button type="button" className="primary-button button-sm" disabled={submitting} onClick={() => updateConsent(item, 'granted')}>Accorder</button>
                                                <button type="button" className="danger-button button-sm" disabled={submitting} onClick={() => updateConsent(item, 'refused')}>Refuser</button>
                                            </>
                                        )}
                                        {canDelete && section === 'records' && (
                                            <button type="button" className="danger-button button-sm" onClick={() => deleteRecord(item)}>Suppr.</button>
                                        )}
                                    </div>
                                </article>
                            ))}
                        </div>
                    )}
                </section>
            )}

            {!loading && !loadingList && section === 'households' && (
                <section className="admin-directory-card">
                    <div className="admin-directory-head">
                        <div>
                            <strong>Menages</strong>
                            <small>{households.length} menage(s)</small>
                        </div>
                        <div className="table-header-actions">
                            {canCreate && (
                                <Button type="button" size="sm" onClick={() => { setCreateMode('household'); navigate('/modules/beneficiaries/create'); }}>Nouveau menage</Button>
                            )}
                        </div>
                    </div>
                    <div className="roles-toolbar" style={{ margin: 16, boxShadow: 'none' }}>
                        <div className="roles-search">
                            <label htmlFor="hh-search">Rechercher</label>
                            <input id="hh-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Chef de menage, code..." />
                        </div>
                    </div>
                    {households.length === 0 ? (
                        <ResourceEmpty title="Aucun menage" text="Creez un menage pour rattacher des beneficiaires." actionTo={canCreate ? '/modules/beneficiaries/create' : null} actionLabel="Creer" />
                    ) : (
                        <div className="admin-directory-list">
                            {households.map((item) => (
                                <article className="admin-person-row resource-record-row has-actions" key={item.id}>
                                    <div className="admin-person-identity">
                                        <b className="tone-agent">HH</b>
                                        <div>
                                            <strong>{item.head_name}</strong>
                                            <small>{item.household_code} · {item.location?.name || '—'}</small>
                                        </div>
                                    </div>
                                    <div className="admin-person-meta">
                                        <span>{item.size} pers.</span>
                                        <small>Taille</small>
                                    </div>
                                    <div className="admin-person-meta">
                                        <span>Score {item.vulnerability_score ?? 0}</span>
                                        <small>{item.beneficiaries_count ?? 0} membres</small>
                                    </div>
                                    <div className="admin-person-status">
                                        <i className={`status-pill ${statusTone(item.workflow_status)}`}>{item.workflow_status || 'draft'}</i>
                                    </div>
                                </article>
                            ))}
                        </div>
                    )}
                </section>
            )}

            {!loading && !loadingList && section === 'documents' && (
                <section className="admin-directory-card">
                    <div className="admin-directory-head">
                        <div>
                            <strong>Documents beneficiaires</strong>
                            <small>{documents.length} document(s)</small>
                        </div>
                    </div>
                    <div className="roles-toolbar" style={{ margin: 16, boxShadow: 'none' }}>
                        <div className="roles-search">
                            <label htmlFor="doc-search">Rechercher</label>
                            <input id="doc-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Type, fichier..." />
                        </div>
                        <div className="roles-search">
                            <label htmlFor="doc-status">Validation</label>
                            <select id="doc-status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                                <option value="">En attente</option>
                                <option value="pending">En attente</option>
                                <option value="validated">Valides</option>
                                <option value="rejected">Rejetes</option>
                            </select>
                        </div>
                    </div>
                    {documents.length === 0 ? (
                        <ResourceEmpty title="Aucun document" text="Deposez des pieces depuis la fiche beneficiaire." actionTo="/modules/beneficiaries/records" actionLabel="Registre" />
                    ) : (
                        <div className="admin-directory-list">
                            {documents.map((item) => (
                                <article className="admin-person-row resource-record-row has-actions" key={item.id}>
                                    <div className="admin-person-identity">
                                        <b className="tone-manager">DC</b>
                                        <div>
                                            <strong>{item.document_type}</strong>
                                            <small>{item.original_name || 'fichier'} · {fullName(item.beneficiary || {})}</small>
                                        </div>
                                    </div>
                                    <div className="admin-person-meta">
                                        <span>{item.beneficiary?.location?.name || '—'}</span>
                                        <small>Localisation</small>
                                    </div>
                                    <div className="admin-person-status">
                                        <i className={`status-pill ${statusTone(item.validation_status)}`}>{item.validation_status}</i>
                                    </div>
                                    <div className="table-actions registry-row-actions">
                                        <button type="button" className="ghost-button button-sm" onClick={() => downloadDocument(item)}>Telecharger</button>
                                        {item.beneficiary && (
                                            <button type="button" className="ghost-button button-sm" onClick={() => openRecord(item.beneficiary)}>Fiche</button>
                                        )}
                                        {canApprove && item.validation_status === 'pending' && (
                                            <>
                                                <button type="button" className="primary-button button-sm" disabled={submitting} onClick={() => validateDocument(item, 'validated')}>Valider</button>
                                                <button type="button" className="danger-button button-sm" disabled={submitting} onClick={() => validateDocument(item, 'rejected')}>Rejeter</button>
                                            </>
                                        )}
                                    </div>
                                </article>
                            ))}
                        </div>
                    )}
                </section>
            )}

            {!loading && section === 'create' && canCreate && (
                <form className="admin-create-page" onSubmit={createMode === 'beneficiary' ? submitBeneficiary : submitHousehold}>
                    <div className="roles-domain-tabs" style={{ marginBottom: 4 }}>
                        <button type="button" className={createMode === 'beneficiary' ? 'active' : undefined} onClick={() => setCreateMode('beneficiary')}>Beneficiaire</button>
                        <button type="button" className={createMode === 'household' ? 'active' : undefined} onClick={() => setCreateMode('household')}>Menage</button>
                    </div>
                    <section className="admin-form-card">
                        <div className="admin-form-section">
                            <div className="admin-form-section-head">
                                <strong>{createMode === 'beneficiary' ? 'Nouveau beneficiaire' : 'Nouveau menage'}</strong>
                                <small>Saisie guidee protection & accountability.</small>
                            </div>
                            <div className="admin-form-grid">
                                {createMode === 'beneficiary' && (
                                    <>
                                        <label>Prenom<input value={form.first_name} onChange={(e) => setForm({ ...form, first_name: e.target.value })} required /></label>
                                        <label>Nom<input value={form.last_name} onChange={(e) => setForm({ ...form, last_name: e.target.value })} required /></label>
                                        <label>Genre
                                            <select value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })}>
                                                <option value="">—</option>
                                                <option value="F">Feminin</option>
                                                <option value="M">Masculin</option>
                                                <option value="Autre">Autre</option>
                                            </select>
                                        </label>
                                        <label>Naissance<input type="date" value={form.birth_date} onChange={(e) => setForm({ ...form, birth_date: e.target.value })} /></label>
                                        <label>Localisation
                                            <select value={form.location_id} onChange={(e) => setForm({ ...form, location_id: e.target.value })} required>
                                                <option value="">Selectionner</option>
                                                {locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                                            </select>
                                        </label>
                                        <label>Projet
                                            <select value={form.project_id} onChange={(e) => setForm({ ...form, project_id: e.target.value })}>
                                                <option value="">Aucun</option>
                                                {projects.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
                                            </select>
                                        </label>
                                        <label>Menage
                                            <select value={form.household_id} onChange={(e) => setForm({ ...form, household_id: e.target.value })}>
                                                <option value="">Aucun</option>
                                                {households.map((h) => <option key={h.id} value={h.id}>{h.head_name} ({h.household_code})</option>)}
                                            </select>
                                        </label>
                                        <label>Consentement
                                            <select value={form.consent_status} onChange={(e) => setForm({ ...form, consent_status: e.target.value })}>
                                                <option value="pending">En attente</option>
                                                <option value="granted">Accorde</option>
                                                <option value="refused">Refuse</option>
                                            </select>
                                        </label>
                                        <label>Telephone<input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></label>
                                        <label>Piece d'identite<input value={form.id_document_number} onChange={(e) => setForm({ ...form, id_document_number: e.target.value })} /></label>
                                        <div className="span-2">
                                            <small style={{ fontWeight: 700 }}>Vulnerabilites</small>
                                            <div className="resource-chip-row" style={{ marginTop: 8 }}>
                                                {categories.map((cat) => (
                                                    <button key={cat.id} type="button" className="ghost-button button-sm" onClick={() => toggleVuln(cat.id)}>
                                                        {form.vulnerability_category_ids.includes(cat.id) ? '✓ ' : ''}{cat.name}
                                                    </button>
                                                ))}
                                                {categories.length === 0 && <span className="muted">Aucune categorie en base.</span>}
                                            </div>
                                        </div>
                                    </>
                                )}
                                {createMode === 'household' && (
                                    <>
                                        <label>Chef de menage
                                            <input value={householdForm.head_name} onChange={(e) => setHouseholdForm({ ...householdForm, head_name: e.target.value })} required />
                                        </label>
                                        <label>Localisation
                                            <select value={householdForm.location_id} onChange={(e) => setHouseholdForm({ ...householdForm, location_id: e.target.value })} required>
                                                <option value="">Selectionner</option>
                                                {locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                                            </select>
                                        </label>
                                        <label>Taille
                                            <input type="number" min="1" value={householdForm.size} onChange={(e) => setHouseholdForm({ ...householdForm, size: e.target.value })} />
                                        </label>
                                        <label>Score vulnerabilite
                                            <input type="number" min="0" max="100" value={householdForm.vulnerability_score} onChange={(e) => setHouseholdForm({ ...householdForm, vulnerability_score: e.target.value })} />
                                        </label>
                                        <label className="span-2">Adresse
                                            <textarea value={householdForm.address} onChange={(e) => setHouseholdForm({ ...householdForm, address: e.target.value })} rows={2} />
                                        </label>
                                    </>
                                )}
                            </div>
                        </div>
                    </section>
                    <div className="roles-savebar dirty">
                        <div>
                            <strong>Pret a enregistrer</strong>
                            <small>Beneficiaires · {createMode}</small>
                        </div>
                        <div className="roles-savebar-actions">
                            <Button type="button" variant="ghost" onClick={() => navigate('/modules/beneficiaries/records')} disabled={submitting}>Annuler</Button>
                            <Button loading={submitting}>Enregistrer</Button>
                        </div>
                    </div>
                </form>
            )}

            <BeneficiaryDrawer
                open={Boolean(detail)}
                beneficiary={detail}
                loading={detailLoading}
                categories={categories}
                canEdit={canUpdate}
                canApprove={canApprove}
                busy={submitting}
                onClose={() => setDetail(null)}
                onSave={saveRecord}
                onUploadDocument={uploadDocument}
                onValidateDocument={validateDocument}
                onDownloadDocument={downloadDocument}
            />
        </ResourceShell>
    );
}
