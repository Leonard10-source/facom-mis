import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { api, validationSummary } from '../../api/client';
import { Button } from '../../components/ui/Button';
import { useToast } from '../../components/ui/ToastProvider';
import { useAuth } from '../../hooks/useAuth';
import { can } from '../../utils/permissions';
import { resolveResourceConfig } from './resourceConfigs';
import { ResourceActionGrid, ResourceEmpty, ResourceShell } from './ResourceShell';

const SECTIONS = ['overview', 'records', 'activities', 'stakeholders', 'create', 'exports'];
const LIST_SECTIONS = ['records', 'activities', 'stakeholders', 'exports'];

function formatDate(value) {
    if (!value) return '—';
    return String(value).slice(0, 10);
}

function money(value, currency = 'USD') {
    if (value === null || value === undefined || value === '') return '—';
    return `${Number(value).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} ${currency}`;
}

function statusTone(value) {
    const text = String(value || '').toLowerCase();
    if (['active', 'completed', 'approved', 'ongoing'].some((t) => text.includes(t))) return 'success';
    if (['cancelled', 'closed', 'late', 'rejected'].some((t) => text.includes(t))) return 'danger';
    if (['draft', 'paused', 'planned', 'submitted'].some((t) => text.includes(t))) return 'warning';
    return 'soft';
}

function emptyProjectForm() {
    return {
        title: '',
        objective: '',
        smart_objectives: '',
        start_date: '',
        end_date: '',
        planned_budget: '',
        currency: 'USD',
        progress: '0',
        status: 'active',
        workflow_status: 'draft',
        location_id: '',
        donor_ids: [],
        partner_ids: [],
    };
}

function emptyActivityForm() {
    return {
        project_id: '',
        title: '',
        description: '',
        planned_start_date: '',
        planned_end_date: '',
        progress: '0',
        status: 'planned',
    };
}

function ProjectDrawer({
    open,
    project,
    loading,
    donors,
    partners,
    canEdit,
    canCreateActivity,
    busy,
    onClose,
    onSave,
    onAddActivity,
}) {
    const [editing, setEditing] = useState(false);
    const [form, setForm] = useState(emptyProjectForm());
    const [activityOpen, setActivityOpen] = useState(false);
    const [activityForm, setActivityForm] = useState(emptyActivityForm());

    useEffect(() => {
        if (!project) return;
        setEditing(false);
        setActivityOpen(false);
        setForm({
            title: project.title || '',
            objective: project.objective || '',
            smart_objectives: project.smart_objectives || '',
            start_date: formatDate(project.start_date) === '—' ? '' : formatDate(project.start_date),
            end_date: formatDate(project.end_date) === '—' ? '' : formatDate(project.end_date),
            planned_budget: project.planned_budget ?? '',
            currency: project.currency || 'USD',
            progress: String(project.progress ?? 0),
            status: project.status || 'active',
            workflow_status: project.workflow_status || 'draft',
            location_id: project.location_id || '',
            donor_ids: (project.donors || []).map((d) => d.id),
            partner_ids: (project.partners || []).map((p) => p.id),
        });
    }, [project?.id, open]);

    if (!open) return null;

    function toggleId(listKey, id) {
        const current = form[listKey] || [];
        const next = current.includes(id) ? current.filter((value) => value !== id) : [...current, id];
        setForm({ ...form, [listKey]: next });
    }

    async function submitEdit(event) {
        event.preventDefault();
        await onSave({
            ...form,
            planned_budget: form.planned_budget === '' ? null : Number(form.planned_budget),
            progress: Number(form.progress || 0),
            location_id: form.location_id || null,
            start_date: form.start_date || null,
            end_date: form.end_date || null,
            objective: form.objective || null,
            smart_objectives: form.smart_objectives || null,
        });
        setEditing(false);
    }

    async function submitActivity(event) {
        event.preventDefault();
        await onAddActivity({
            title: activityForm.title,
            description: activityForm.description || null,
            planned_start_date: activityForm.planned_start_date || null,
            planned_end_date: activityForm.planned_end_date || null,
            progress: Number(activityForm.progress || 0),
            status: activityForm.status,
        });
        setActivityForm(emptyActivityForm());
        setActivityOpen(false);
    }

    return (
        <div className="drawer-backdrop" onClick={onClose} role="presentation">
            <aside className="record-drawer record-drawer-wide" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
                <div className="drawer-header">
                    <div>
                        <p className="eyebrow">{editing ? 'Edition projet' : 'Fiche projet'}</p>
                        <h3>{loading ? 'Chargement...' : (project?.title || 'Projet')}</h3>
                        {project?.code && <small className="drawer-subtitle">{project.code}</small>}
                    </div>
                    <div className="drawer-header-actions">
                        {!editing && canEdit && project && !loading && (
                            <Button type="button" variant="ghost" size="sm" onClick={() => setEditing(true)}>Modifier</Button>
                        )}
                        <Button type="button" variant="ghost" size="sm" onClick={onClose}>Fermer</Button>
                    </div>
                </div>

                {loading && <p className="loading">Chargement...</p>}

                {!loading && project && editing && (
                    <form className="drawer-edit-form" onSubmit={submitEdit}>
                        <div className="drawer-edit-grid">
                            <label>Titre<input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required /></label>
                            <label>Avancement %
                                <input type="number" min="0" max="100" value={form.progress} onChange={(e) => setForm({ ...form, progress: e.target.value })} />
                            </label>
                            <label>Debut<input type="date" value={form.start_date} onChange={(e) => setForm({ ...form, start_date: e.target.value })} /></label>
                            <label>Fin<input type="date" value={form.end_date} onChange={(e) => setForm({ ...form, end_date: e.target.value })} /></label>
                            <label>Budget
                                <input type="number" min="0" step="0.01" value={form.planned_budget} onChange={(e) => setForm({ ...form, planned_budget: e.target.value })} />
                            </label>
                            <label>Devise
                                <select value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value })}>
                                    <option value="USD">USD</option>
                                    <option value="CDF">CDF</option>
                                </select>
                            </label>
                            <label>Statut
                                <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                                    <option value="draft">Brouillon</option>
                                    <option value="active">Actif</option>
                                    <option value="paused">En pause</option>
                                    <option value="completed">Termine</option>
                                    <option value="closed">Cloture</option>
                                </select>
                            </label>
                            <label>Workflow
                                <select value={form.workflow_status} onChange={(e) => setForm({ ...form, workflow_status: e.target.value })}>
                                    <option value="draft">Brouillon</option>
                                    <option value="submitted">Soumis</option>
                                    <option value="validated">Valide</option>
                                    <option value="approved">Approuve</option>
                                    <option value="rejected">Rejete</option>
                                </select>
                            </label>
                            <label className="span-2">Objectif
                                <textarea value={form.objective} onChange={(e) => setForm({ ...form, objective: e.target.value })} rows={2} />
                            </label>
                            <div className="span-2">
                                <small style={{ fontWeight: 700 }}>Bailleurs</small>
                                <div className="resource-chip-row" style={{ marginTop: 8 }}>
                                    {donors.map((donor) => (
                                        <button
                                            key={donor.id}
                                            type="button"
                                            className={`ghost-button button-sm${form.donor_ids.includes(donor.id) ? ' active' : ''}`}
                                            onClick={() => toggleId('donor_ids', donor.id)}
                                        >
                                            {donor.name}
                                        </button>
                                    ))}
                                </div>
                            </div>
                            <div className="span-2">
                                <small style={{ fontWeight: 700 }}>Partenaires</small>
                                <div className="resource-chip-row" style={{ marginTop: 8 }}>
                                    {partners.map((partner) => (
                                        <button
                                            key={partner.id}
                                            type="button"
                                            className={`ghost-button button-sm${form.partner_ids.includes(partner.id) ? ' active' : ''}`}
                                            onClick={() => toggleId('partner_ids', partner.id)}
                                        >
                                            {partner.name}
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

                {!loading && project && !editing && (
                    <div className="drawer-body">
                        <div className="drawer-grid">
                            <div><small>Localisation</small><strong>{project.location?.name || 'Global'}</strong></div>
                            <div><small>Avancement</small><strong>{project.progress ?? 0}%</strong></div>
                            <div><small>Debut</small><strong>{formatDate(project.start_date)}</strong></div>
                            <div><small>Fin</small><strong>{formatDate(project.end_date)}</strong></div>
                            <div><small>Budget</small><strong>{money(project.planned_budget, project.currency)}</strong></div>
                            <div><small>Statut</small><strong>{project.status}</strong></div>
                        </div>
                        {project.objective && <p className="muted">{project.objective}</p>}

                        <section className="drawer-relation">
                            <div className="drawer-relation-head">
                                <h4>Bailleurs / partenaires</h4>
                                <span>{(project.donors?.length || 0) + (project.partners?.length || 0)}</span>
                            </div>
                            <ul>
                                {(project.donors || []).map((d) => <li key={`d-${d.id}`}>Bailleur · {d.name}</li>)}
                                {(project.partners || []).map((p) => <li key={`p-${p.id}`}>Partenaire · {p.name}{p.pivot?.role ? ` (${p.pivot.role})` : ''}</li>)}
                                {(project.donors || []).length === 0 && (project.partners || []).length === 0 && (
                                    <li>Aucun rattachement.</li>
                                )}
                            </ul>
                        </section>

                        <section className="drawer-relation">
                            <div className="drawer-relation-head">
                                <h4>Activites</h4>
                                <span>{project.activities?.length || 0}</span>
                            </div>
                            {canCreateActivity && (
                                <div style={{ marginBottom: 10 }}>
                                    <Button type="button" size="sm" variant={activityOpen ? 'ghost' : 'primary'} onClick={() => setActivityOpen((v) => !v)}>
                                        {activityOpen ? 'Fermer' : 'Nouvelle activite'}
                                    </Button>
                                </div>
                            )}
                            {activityOpen && (
                                <form className="hr-inline-form" onSubmit={submitActivity}>
                                    <label>Titre<input value={activityForm.title} onChange={(e) => setActivityForm({ ...activityForm, title: e.target.value })} required /></label>
                                    <label>Statut
                                        <select value={activityForm.status} onChange={(e) => setActivityForm({ ...activityForm, status: e.target.value })}>
                                            <option value="planned">Planifiee</option>
                                            <option value="ongoing">En cours</option>
                                            <option value="late">En retard</option>
                                            <option value="completed">Terminee</option>
                                            <option value="cancelled">Annulee</option>
                                        </select>
                                    </label>
                                    <label>Debut<input type="date" value={activityForm.planned_start_date} onChange={(e) => setActivityForm({ ...activityForm, planned_start_date: e.target.value })} /></label>
                                    <label>Fin<input type="date" value={activityForm.planned_end_date} onChange={(e) => setActivityForm({ ...activityForm, planned_end_date: e.target.value })} /></label>
                                    <label className="span-2">Description
                                        <textarea value={activityForm.description} onChange={(e) => setActivityForm({ ...activityForm, description: e.target.value })} rows={2} />
                                    </label>
                                    <div className="hr-inline-form-actions"><Button loading={busy}>Ajouter</Button></div>
                                </form>
                            )}
                            {(project.activities || []).length === 0 ? (
                                <p className="muted">Aucune activite.</p>
                            ) : (
                                <ul>
                                    {(project.activities || []).slice(0, 12).map((activity) => (
                                        <li key={activity.id}>
                                            {activity.title} · {activity.status} · {activity.progress ?? 0}%
                                            {' · '}{formatDate(activity.planned_start_date)} → {formatDate(activity.planned_end_date)}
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

export default function ProjectsPage() {
    const { section = 'overview' } = useParams();
    const config = resolveResourceConfig('projects');
    const { auth } = useAuth();
    const toast = useToast();
    const navigate = useNavigate();

    const [overview, setOverview] = useState(null);
    const [locations, setLocations] = useState([]);
    const [projects, setProjects] = useState([]);
    const [activities, setActivities] = useState([]);
    const [stakeholders, setStakeholders] = useState([]);
    const [donors, setDonors] = useState([]);
    const [partners, setPartners] = useState([]);
    const [loading, setLoading] = useState(true);
    const [loadingList, setLoadingList] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState('');
    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState('');
    const [createMode, setCreateMode] = useState('project');
    const [form, setForm] = useState(emptyProjectForm);
    const [activityForm, setActivityForm] = useState(emptyActivityForm);
    const [detail, setDetail] = useState(null);
    const [detailLoading, setDetailLoading] = useState(false);

    const canCreate = can(auth, 'projects', 'create');
    const canUpdate = can(auth, 'projects', 'update');
    const canDelete = can(auth, 'projects', 'delete');

    const availableSections = useMemo(() => {
        const items = ['overview', 'records', 'activities', 'stakeholders'];
        if (canCreate) items.push('create');
        if (can(auth, 'projects', 'export')) items.push('exports');
        return items;
    }, [auth, canCreate]);

    const loadOverview = useCallback(async () => {
        setLoading(true);
        setError('');
        try {
            const [summary, locationResponse] = await Promise.all([
                api('/v1/projects/summary'),
                api('/locations').catch(() => ({ locations: [] })),
            ]);
            setOverview(summary);
            setLocations(locationResponse.locations || []);
            setDonors(summary.donors || []);
            setPartners(summary.partners || []);
        } catch (requestError) {
            setError(validationSummary(requestError));
        } finally {
            setLoading(false);
        }
    }, []);

    const loadProjects = useCallback(async () => {
        setLoadingList(true);
        try {
            const params = new URLSearchParams({ per_page: '50' });
            if (search.trim()) params.set('search', search.trim());
            if (statusFilter) params.set('status', statusFilter);
            const response = await api(`/v1/projects?${params}`);
            setProjects(response.projects || []);
        } catch (requestError) {
            toast.error(validationSummary(requestError));
            setProjects([]);
        } finally {
            setLoadingList(false);
        }
    }, [search, statusFilter, toast]);

    const loadActivities = useCallback(async () => {
        setLoadingList(true);
        try {
            const params = new URLSearchParams({ per_page: '50' });
            if (search.trim()) params.set('search', search.trim());
            if (statusFilter) params.set('status', statusFilter);
            const response = await api(`/v1/projects/activities?${params}`);
            setActivities(response.activities || []);
        } catch (requestError) {
            toast.error(validationSummary(requestError));
            setActivities([]);
        } finally {
            setLoadingList(false);
        }
    }, [search, statusFilter, toast]);

    const loadStakeholders = useCallback(async () => {
        setLoadingList(true);
        try {
            const response = await api('/v1/projects/stakeholders');
            setStakeholders(response.stakeholders || []);
            setDonors(response.donors || []);
            setPartners(response.partners || []);
        } catch (requestError) {
            toast.error(validationSummary(requestError));
            setStakeholders([]);
        } finally {
            setLoadingList(false);
        }
    }, [toast]);

    useEffect(() => { loadOverview(); }, [loadOverview]);
    useEffect(() => { setSearch(''); setStatusFilter(''); }, [section]);

    useEffect(() => {
        if (!LIST_SECTIONS.includes(section) && section !== 'create') return undefined;
        const timer = setTimeout(() => {
            if (section === 'records' || section === 'exports' || section === 'create') loadProjects();
            if (section === 'activities') loadActivities();
            if (section === 'stakeholders') loadStakeholders();
        }, 250);
        return () => clearTimeout(timer);
    }, [section, search, statusFilter, loadProjects, loadActivities, loadStakeholders]);

    if (!SECTIONS.includes(section) || !availableSections.includes(section)) {
        return <Navigate to="/modules/projects/overview" replace />;
    }

    const summary = overview?.summary || {};
    const statistics = overview?.statistics || {};

    async function openProject(item) {
        setDetailLoading(true);
        setDetail(item);
        try {
            const response = await api(`/v1/projects/${item.id}`);
            setDetail(response.project || item);
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        } finally {
            setDetailLoading(false);
        }
    }

    async function saveProject(payload) {
        if (!detail?.id) return;
        setSubmitting(true);
        try {
            const response = await api(`/v1/projects/${detail.id}`, { method: 'PUT', body: payload });
            setDetail(response.project || { ...detail, ...payload });
            toast.success('Projet mis a jour.');
            await loadOverview();
            if (['records', 'exports'].includes(section)) await loadProjects();
            if (section === 'stakeholders') await loadStakeholders();
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        } finally {
            setSubmitting(false);
        }
    }

    async function addActivityToProject(payload) {
        if (!detail?.id) return;
        setSubmitting(true);
        try {
            await api(`/v1/projects/${detail.id}/activities`, { method: 'POST', body: payload });
            toast.success('Activite ajoutee.');
            await openProject(detail);
            await loadOverview();
            if (section === 'activities') await loadActivities();
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        } finally {
            setSubmitting(false);
        }
    }

    async function deleteProject(item) {
        if (!canDelete) return;
        if (!window.confirm(`Supprimer le projet « ${item.title} » ?`)) return;
        try {
            await api(`/v1/projects/${item.id}`, { method: 'DELETE' });
            toast.success('Projet supprime.');
            if (detail?.id === item.id) setDetail(null);
            await loadOverview();
            await loadProjects();
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        }
    }

    async function updateActivityStatus(item, status) {
        if (!canUpdate) return;
        setSubmitting(true);
        try {
            await api(`/v1/projects/${item.project_id}/activities/${item.id}`, {
                method: 'PUT',
                body: { status, progress: status === 'completed' ? 100 : item.progress },
            });
            toast.success('Activite mise a jour.');
            await loadActivities();
            await loadOverview();
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        } finally {
            setSubmitting(false);
        }
    }

    async function submitProject(event) {
        event.preventDefault();
        setSubmitting(true);
        try {
            const payload = {
                ...form,
                planned_budget: form.planned_budget === '' ? null : Number(form.planned_budget),
                progress: Number(form.progress || 0),
                location_id: form.location_id || null,
                start_date: form.start_date || null,
                end_date: form.end_date || null,
                objective: form.objective || null,
                smart_objectives: form.smart_objectives || null,
            };
            await api('/v1/projects', { method: 'POST', body: payload });
            toast.success('Projet cree.');
            setForm(emptyProjectForm());
            await loadOverview();
            navigate('/modules/projects/records');
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        } finally {
            setSubmitting(false);
        }
    }

    async function submitActivity(event) {
        event.preventDefault();
        setSubmitting(true);
        try {
            await api(`/v1/projects/${activityForm.project_id}/activities`, {
                method: 'POST',
                body: {
                    title: activityForm.title,
                    description: activityForm.description || null,
                    planned_start_date: activityForm.planned_start_date || null,
                    planned_end_date: activityForm.planned_end_date || null,
                    progress: Number(activityForm.progress || 0),
                    status: activityForm.status,
                },
            });
            toast.success('Activite creee.');
            setActivityForm(emptyActivityForm());
            await loadOverview();
            navigate('/modules/projects/activities');
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        } finally {
            setSubmitting(false);
        }
    }

    function toggleId(listKey, id) {
        const current = form[listKey] || [];
        const next = current.includes(id) ? current.filter((value) => value !== id) : [...current, id];
        setForm({ ...form, [listKey]: next });
    }

    function openExport(format) {
        window.open(`/api/v1/exports/projects/${format}`, '_blank', 'noopener,noreferrer');
    }

    const filteredStakeholders = stakeholders.filter((item) => {
        const needle = search.trim().toLowerCase();
        if (!needle) return true;
        return JSON.stringify(item).toLowerCase().includes(needle);
    });

    return (
        <ResourceShell
            config={config}
            auth={auth}
            section={section}
            stats={summary}
            metaRight={(
                <>
                    <span className="role-chip">{summary.projects_active ?? 0} actifs</span>
                    <small>{summary.average_progress ?? 0}% avancement</small>
                </>
            )}
        >
            {error && <p className="form-error" role="alert">{error}</p>}
            {(loading || loadingList) && <p className="loading">Chargement Projets...</p>}

            {!loading && section === 'overview' && (
                <>
                    <ResourceActionGrid
                        config={config}
                        auth={auth}
                        counts={{
                            records: summary.projects_total || 0,
                            activities: summary.activities_total || 0,
                            late: summary.activities_late || 0,
                            ending: summary.ending_soon || 0,
                        }}
                    />
                    <section className="hr-alert-grid" aria-label="Alertes projets">
                        <article className="tone-success">
                            <strong>{summary.projects_active ?? 0}</strong>
                            <span>Projets actifs</span>
                        </article>
                        <article className={(summary.activities_late || 0) > 0 ? 'tone-warning' : undefined}>
                            <strong>{summary.activities_late ?? 0}</strong>
                            <span>Activites en retard</span>
                        </article>
                        <article className={(summary.ending_soon || 0) > 0 ? 'tone-warning' : undefined}>
                            <strong>{summary.ending_soon ?? 0}</strong>
                            <span>Echeances sous 60 jours</span>
                        </article>
                        <article>
                            <strong>{summary.average_progress ?? 0}%</strong>
                            <span>Avancement moyen</span>
                        </article>
                        <article>
                            <strong>{money(summary.planned_budget_total)}</strong>
                            <span>Budget portefeuille</span>
                        </article>
                        <article className={(summary.low_progress || 0) > 0 ? 'tone-warning' : undefined}>
                            <strong>{summary.low_progress ?? 0}</strong>
                            <span>Actifs sous 40%</span>
                        </article>
                    </section>

                    {Array.isArray(statistics.ending_soon) && statistics.ending_soon.length > 0 && (
                        <section className="admin-directory-card hr-overview-list">
                            <div className="admin-form-section-head">
                                <strong>Projets a echeance</strong>
                                <small><Link to="/modules/projects/records">Ouvrir portefeuille</Link></small>
                            </div>
                            <ul>
                                {statistics.ending_soon.slice(0, 8).map((item) => (
                                    <li key={item.id}>
                                        <button type="button" className="linkish" onClick={() => openProject(item)}>{item.title}</button>
                                        <span>Fin {formatDate(item.end_date)} · {item.progress ?? 0}%</span>
                                    </li>
                                ))}
                            </ul>
                        </section>
                    )}
                </>
            )}

            {!loading && !loadingList && (section === 'records' || section === 'exports') && (
                <section className="admin-directory-card">
                    <div className="admin-directory-head">
                        <div>
                            <strong>{section === 'exports' ? 'Exports portefeuille' : 'Portefeuille projets'}</strong>
                            <small>{projects.length} resultat(s)</small>
                        </div>
                        <div className="table-header-actions">
                            {section === 'exports' && can(auth, 'projects', 'export') && (
                                <>
                                    <button className="ghost-button button-sm" type="button" onClick={() => openExport('pdf')}>PDF</button>
                                    <button className="primary-button button-sm" type="button" onClick={() => openExport('excel')}>Excel</button>
                                </>
                            )}
                            {section === 'records' && canCreate && (
                                <Link className="primary-button button-sm" to="/modules/projects/create">Nouveau projet</Link>
                            )}
                        </div>
                    </div>
                    <div className="roles-toolbar" style={{ margin: 16, boxShadow: 'none' }}>
                        <div className="roles-search">
                            <label htmlFor="prj-search">Rechercher</label>
                            <input id="prj-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Titre, code..." />
                        </div>
                        <div className="roles-search">
                            <label htmlFor="prj-status">Statut</label>
                            <select id="prj-status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                                <option value="">Tous</option>
                                <option value="active">Actifs</option>
                                <option value="draft">Brouillon</option>
                                <option value="paused">En pause</option>
                                <option value="completed">Termines</option>
                                <option value="closed">Clotures</option>
                            </select>
                        </div>
                    </div>
                    {projects.length === 0 ? (
                        <ResourceEmpty title="Aucun projet" text="Creez un premier projet du portefeuille." actionTo={canCreate ? '/modules/projects/create' : null} actionLabel="Nouveau projet" />
                    ) : (
                        <div className="admin-directory-list">
                            {projects.map((item) => (
                                <article className="admin-person-row resource-record-row has-actions" key={item.id}>
                                    <div className="admin-person-identity">
                                        <b className="tone-manager">PR</b>
                                        <div>
                                            <strong>{item.title}</strong>
                                            <small>{item.code} · {item.location?.name || 'Global'}</small>
                                        </div>
                                    </div>
                                    <div className="admin-person-meta">
                                        <span>{item.progress ?? 0}%</span>
                                        <small>{formatDate(item.start_date)} → {formatDate(item.end_date)}</small>
                                    </div>
                                    <div className="admin-person-meta">
                                        <span>{money(item.planned_budget, item.currency)}</span>
                                        <small>{item.activities_count ?? 0} activites</small>
                                    </div>
                                    <div className="admin-person-status">
                                        <i className={`status-pill ${statusTone(item.status)}`}>{item.status}</i>
                                    </div>
                                    <div className="table-actions registry-row-actions">
                                        <button type="button" className="ghost-button button-sm" onClick={() => openProject(item)}>Voir</button>
                                        {canDelete && (
                                            <button type="button" className="danger-button button-sm" onClick={() => deleteProject(item)}>Suppr.</button>
                                        )}
                                    </div>
                                </article>
                            ))}
                        </div>
                    )}
                </section>
            )}

            {!loading && !loadingList && section === 'activities' && (
                <section className="admin-directory-card">
                    <div className="admin-directory-head">
                        <div>
                            <strong>Activites programmes</strong>
                            <small>{activities.length} resultat(s)</small>
                        </div>
                        <div className="table-header-actions">
                            {canCreate && (
                                <Button type="button" size="sm" onClick={() => { setCreateMode('activity'); navigate('/modules/projects/create'); }}>Nouvelle activite</Button>
                            )}
                        </div>
                    </div>
                    <div className="roles-toolbar" style={{ margin: 16, boxShadow: 'none' }}>
                        <div className="roles-search">
                            <label htmlFor="act-search">Rechercher</label>
                            <input id="act-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Titre activite..." />
                        </div>
                        <div className="roles-search">
                            <label htmlFor="act-status">Statut</label>
                            <select id="act-status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                                <option value="">Tous</option>
                                <option value="planned">Planifiees</option>
                                <option value="ongoing">En cours</option>
                                <option value="late">En retard</option>
                                <option value="completed">Terminees</option>
                            </select>
                        </div>
                    </div>
                    {activities.length === 0 ? (
                        <ResourceEmpty title="Aucune activite" text="Planifiez des activites rattachees aux projets." actionTo={canCreate ? '/modules/projects/create' : null} actionLabel="Creer" />
                    ) : (
                        <div className="admin-directory-list">
                            {activities.map((item) => (
                                <article className="admin-person-row resource-record-row has-actions" key={item.id}>
                                    <div className="admin-person-identity">
                                        <b className="tone-agent">AC</b>
                                        <div>
                                            <strong>{item.title}</strong>
                                            <small>{item.project?.title || `Projet #${item.project_id}`}</small>
                                        </div>
                                    </div>
                                    <div className="admin-person-meta">
                                        <span>{formatDate(item.planned_start_date)} → {formatDate(item.planned_end_date)}</span>
                                        <small>Periode</small>
                                    </div>
                                    <div className="admin-person-meta">
                                        <span>{item.progress ?? 0}%</span>
                                        <small>Avancement</small>
                                    </div>
                                    <div className="admin-person-status">
                                        <i className={`status-pill ${statusTone(item.status)}`}>{item.status}</i>
                                    </div>
                                    <div className="table-actions registry-row-actions">
                                        <button type="button" className="ghost-button button-sm" onClick={() => openProject(item.project || { id: item.project_id })}>Projet</button>
                                        {canUpdate && item.status !== 'completed' && (
                                            <button type="button" className="primary-button button-sm" disabled={submitting} onClick={() => updateActivityStatus(item, item.status === 'planned' ? 'ongoing' : 'completed')}>
                                                {item.status === 'planned' ? 'Demarrer' : 'Terminer'}
                                            </button>
                                        )}
                                        {canUpdate && item.status === 'ongoing' && (
                                            <button type="button" className="danger-button button-sm" disabled={submitting} onClick={() => updateActivityStatus(item, 'late')}>Retard</button>
                                        )}
                                    </div>
                                </article>
                            ))}
                        </div>
                    )}
                </section>
            )}

            {!loading && !loadingList && section === 'stakeholders' && (
                <section className="admin-directory-card">
                    <div className="admin-directory-head">
                        <div>
                            <strong>Partenaires & bailleurs</strong>
                            <small>{filteredStakeholders.length} rattachement(s)</small>
                        </div>
                    </div>
                    <div className="roles-toolbar" style={{ margin: 16, boxShadow: 'none' }}>
                        <div className="roles-search">
                            <label htmlFor="stk-search">Rechercher</label>
                            <input id="stk-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Nom, projet..." />
                        </div>
                    </div>
                    {filteredStakeholders.length === 0 ? (
                        <ResourceEmpty title="Aucun rattachement" text="Rattachez bailleurs et partenaires depuis la fiche projet." actionTo="/modules/projects/records" actionLabel="Portefeuille" />
                    ) : (
                        <div className="admin-directory-list">
                            {filteredStakeholders.map((item) => (
                                <article className="admin-person-row resource-record-row has-actions" key={item.id}>
                                    <div className="admin-person-identity">
                                        <b className="tone-manager">{item.type === 'donor' ? 'BA' : 'PA'}</b>
                                        <div>
                                            <strong>{item.name}</strong>
                                            <small>{item.type === 'donor' ? 'Bailleur' : 'Partenaire'} · {item.entity_type || '—'}</small>
                                        </div>
                                    </div>
                                    <div className="admin-person-meta">
                                        <span>{item.project_title}</span>
                                        <small>Projet</small>
                                    </div>
                                    <div className="admin-person-meta">
                                        <span>{item.type === 'donor' ? money(item.funding_amount, item.currency || 'USD') : (item.role || '—')}</span>
                                        <small>{item.type === 'donor' ? 'Financement' : 'Role'}</small>
                                    </div>
                                    <div className="table-actions registry-row-actions">
                                        <button type="button" className="ghost-button button-sm" onClick={() => openProject({ id: item.project_id, title: item.project_title })}>Fiche projet</button>
                                    </div>
                                </article>
                            ))}
                        </div>
                    )}
                </section>
            )}

            {!loading && section === 'create' && canCreate && (
                <form className="admin-create-page" onSubmit={createMode === 'project' ? submitProject : submitActivity}>
                    <div className="roles-domain-tabs" style={{ marginBottom: 4 }}>
                        <button type="button" className={createMode === 'project' ? 'active' : undefined} onClick={() => setCreateMode('project')}>Projet</button>
                        <button type="button" className={createMode === 'activity' ? 'active' : undefined} onClick={() => setCreateMode('activity')}>Activite</button>
                    </div>
                    <section className="admin-form-card">
                        <div className="admin-form-section">
                            <div className="admin-form-section-head">
                                <strong>{createMode === 'project' ? 'Nouveau projet' : 'Nouvelle activite'}</strong>
                                <small>Saisie guidee portefeuille programmes.</small>
                            </div>
                            <div className="admin-form-grid">
                                {createMode === 'project' && (
                                    <>
                                        <label>Titre<input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required /></label>
                                        <label>Localisation
                                            <select value={form.location_id} onChange={(e) => setForm({ ...form, location_id: e.target.value })}>
                                                <option value="">Global</option>
                                                {locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                                            </select>
                                        </label>
                                        <label>Debut<input type="date" value={form.start_date} onChange={(e) => setForm({ ...form, start_date: e.target.value })} /></label>
                                        <label>Fin<input type="date" value={form.end_date} onChange={(e) => setForm({ ...form, end_date: e.target.value })} /></label>
                                        <label>Budget
                                            <input type="number" min="0" step="0.01" value={form.planned_budget} onChange={(e) => setForm({ ...form, planned_budget: e.target.value })} />
                                        </label>
                                        <label>Devise
                                            <select value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value })}>
                                                <option value="USD">USD</option>
                                                <option value="CDF">CDF</option>
                                            </select>
                                        </label>
                                        <label>Statut
                                            <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                                                <option value="draft">Brouillon</option>
                                                <option value="active">Actif</option>
                                                <option value="paused">En pause</option>
                                            </select>
                                        </label>
                                        <label>Workflow
                                            <select value={form.workflow_status} onChange={(e) => setForm({ ...form, workflow_status: e.target.value })}>
                                                <option value="draft">Brouillon</option>
                                                <option value="submitted">Soumis</option>
                                                <option value="approved">Approuve</option>
                                            </select>
                                        </label>
                                        <label className="span-2">Objectif
                                            <textarea value={form.objective} onChange={(e) => setForm({ ...form, objective: e.target.value })} rows={2} />
                                        </label>
                                        <div className="span-2">
                                            <small style={{ fontWeight: 700 }}>Bailleurs</small>
                                            <div className="resource-chip-row" style={{ marginTop: 8 }}>
                                                {donors.map((donor) => (
                                                    <button key={donor.id} type="button" className="ghost-button button-sm" onClick={() => toggleId('donor_ids', donor.id)}>
                                                        {form.donor_ids.includes(donor.id) ? '✓ ' : ''}{donor.name}
                                                    </button>
                                                ))}
                                                {donors.length === 0 && <span className="muted">Aucun bailleur en base.</span>}
                                            </div>
                                        </div>
                                        <div className="span-2">
                                            <small style={{ fontWeight: 700 }}>Partenaires</small>
                                            <div className="resource-chip-row" style={{ marginTop: 8 }}>
                                                {partners.map((partner) => (
                                                    <button key={partner.id} type="button" className="ghost-button button-sm" onClick={() => toggleId('partner_ids', partner.id)}>
                                                        {form.partner_ids.includes(partner.id) ? '✓ ' : ''}{partner.name}
                                                    </button>
                                                ))}
                                                {partners.length === 0 && <span className="muted">Aucun partenaire en base.</span>}
                                            </div>
                                        </div>
                                    </>
                                )}
                                {createMode === 'activity' && (
                                    <>
                                        <label>Projet
                                            <select value={activityForm.project_id} onChange={(e) => setActivityForm({ ...activityForm, project_id: e.target.value })} required>
                                                <option value="">Selectionner</option>
                                                {projects.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
                                            </select>
                                        </label>
                                        <label>Titre
                                            <input value={activityForm.title} onChange={(e) => setActivityForm({ ...activityForm, title: e.target.value })} required />
                                        </label>
                                        <label>Debut
                                            <input type="date" value={activityForm.planned_start_date} onChange={(e) => setActivityForm({ ...activityForm, planned_start_date: e.target.value })} />
                                        </label>
                                        <label>Fin
                                            <input type="date" value={activityForm.planned_end_date} onChange={(e) => setActivityForm({ ...activityForm, planned_end_date: e.target.value })} />
                                        </label>
                                        <label>Statut
                                            <select value={activityForm.status} onChange={(e) => setActivityForm({ ...activityForm, status: e.target.value })}>
                                                <option value="planned">Planifiee</option>
                                                <option value="ongoing">En cours</option>
                                                <option value="late">En retard</option>
                                            </select>
                                        </label>
                                        <label className="span-2">Description
                                            <textarea value={activityForm.description} onChange={(e) => setActivityForm({ ...activityForm, description: e.target.value })} rows={2} />
                                        </label>
                                    </>
                                )}
                            </div>
                        </div>
                    </section>
                    <div className="roles-savebar dirty">
                        <div>
                            <strong>Pret a enregistrer</strong>
                            <small>Projets · {createMode}</small>
                        </div>
                        <div className="roles-savebar-actions">
                            <Button type="button" variant="ghost" onClick={() => navigate('/modules/projects/records')} disabled={submitting}>Annuler</Button>
                            <Button loading={submitting}>Enregistrer</Button>
                        </div>
                    </div>
                </form>
            )}

            <ProjectDrawer
                open={Boolean(detail)}
                project={detail}
                loading={detailLoading}
                donors={donors}
                partners={partners}
                canEdit={canUpdate}
                canCreateActivity={canCreate}
                busy={submitting}
                onClose={() => setDetail(null)}
                onSave={saveProject}
                onAddActivity={addActivityToProject}
            />
        </ResourceShell>
    );
}
