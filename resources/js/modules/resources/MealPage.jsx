import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { api, validationSummary } from '../../api/client';
import { Button } from '../../components/ui/Button';
import { useToast } from '../../components/ui/ToastProvider';
import { useAuth } from '../../hooks/useAuth';
import { can } from '../../utils/permissions';
import { resolveResourceConfig } from './resourceConfigs';
import { ResourceActionGrid, ResourceEmpty, ResourceShell } from './ResourceShell';

const SECTIONS = ['overview', 'records', 'achievements', 'targets', 'create', 'exports'];
const LIST_SECTIONS = ['records', 'achievements', 'targets', 'exports'];

function formatDate(value) {
    if (!value) return '—';
    return String(value).slice(0, 10);
}

function formatNumber(value) {
    if (value === null || value === undefined || value === '') return '—';
    return Number(value).toLocaleString('fr-FR', { maximumFractionDigits: 2 });
}

function statusTone(value) {
    const text = String(value || '').toLowerCase();
    if (['quantitative', 'completed', 'active'].some((t) => text.includes(t))) return 'success';
    if (['qualitative', 'draft'].some((t) => text.includes(t))) return 'warning';
    return 'soft';
}

function emptyIndicatorForm() {
    return {
        project_id: '',
        code: '',
        name: '',
        type: 'quantitative',
        unit: 'nombre',
        baseline_value: '',
        target_value: '',
        frequency: 'trimestriel',
        definition: '',
    };
}

function emptyAchievementForm() {
    return {
        indicator_id: '',
        period: '',
        achieved_value: '',
        reported_at: new Date().toISOString().slice(0, 10),
        location_id: '',
        comments: '',
    };
}

function emptyTargetForm() {
    return {
        indicator_id: '',
        period: '',
        target_value: '',
        location_id: '',
    };
}

function IndicatorDrawer({
    open,
    indicator,
    loading,
    projects,
    locations,
    canEdit,
    canCreate,
    busy,
    onClose,
    onSave,
    onAddAchievement,
    onAddTarget,
}) {
    const [editing, setEditing] = useState(false);
    const [form, setForm] = useState(emptyIndicatorForm());
    const [achievementOpen, setAchievementOpen] = useState(false);
    const [targetOpen, setTargetOpen] = useState(false);
    const [achievementForm, setAchievementForm] = useState(emptyAchievementForm());
    const [targetForm, setTargetForm] = useState(emptyTargetForm());

    useEffect(() => {
        if (!indicator) return;
        setEditing(false);
        setAchievementOpen(false);
        setTargetOpen(false);
        setForm({
            project_id: indicator.project_id || '',
            code: indicator.code || '',
            name: indicator.name || '',
            type: indicator.type || 'quantitative',
            unit: indicator.unit || '',
            baseline_value: indicator.baseline_value ?? '',
            target_value: indicator.target_value ?? '',
            frequency: indicator.frequency || '',
            definition: indicator.definition || '',
        });
        setAchievementForm({
            ...emptyAchievementForm(),
            indicator_id: indicator.id,
        });
        setTargetForm({
            ...emptyTargetForm(),
            indicator_id: indicator.id,
        });
    }, [indicator?.id, open]);

    if (!open) return null;

    async function submitEdit(event) {
        event.preventDefault();
        await onSave({
            ...form,
            baseline_value: form.baseline_value === '' ? null : Number(form.baseline_value),
            target_value: form.target_value === '' ? null : Number(form.target_value),
            unit: form.unit || null,
            frequency: form.frequency || null,
        });
        setEditing(false);
    }

    async function submitAchievement(event) {
        event.preventDefault();
        await onAddAchievement({
            period: achievementForm.period,
            achieved_value: Number(achievementForm.achieved_value),
            reported_at: achievementForm.reported_at,
            location_id: achievementForm.location_id || null,
            comments: achievementForm.comments || null,
        });
        setAchievementForm({ ...emptyAchievementForm(), indicator_id: indicator.id });
        setAchievementOpen(false);
    }

    async function submitTarget(event) {
        event.preventDefault();
        await onAddTarget({
            indicator_id: indicator.id,
            period: targetForm.period,
            target_value: Number(targetForm.target_value),
            location_id: targetForm.location_id || null,
        });
        setTargetForm({ ...emptyTargetForm(), indicator_id: indicator.id });
        setTargetOpen(false);
    }

    return (
        <div className="drawer-backdrop" onClick={onClose} role="presentation">
            <aside className="record-drawer record-drawer-wide" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
                <div className="drawer-header">
                    <div>
                        <p className="eyebrow">{editing ? 'Edition indicateur' : 'Fiche indicateur'}</p>
                        <h3>{loading ? 'Chargement...' : (indicator?.name || 'Indicateur')}</h3>
                        {indicator?.code && <small className="drawer-subtitle">{indicator.code}</small>}
                    </div>
                    <div className="drawer-header-actions">
                        {!editing && canEdit && indicator && !loading && (
                            <Button type="button" variant="ghost" size="sm" onClick={() => setEditing(true)}>Modifier</Button>
                        )}
                        <Button type="button" variant="ghost" size="sm" onClick={onClose}>Fermer</Button>
                    </div>
                </div>

                {loading && <p className="loading">Chargement...</p>}

                {!loading && indicator && editing && (
                    <form className="drawer-edit-form" onSubmit={submitEdit}>
                        <div className="drawer-edit-grid">
                            <label>Projet
                                <select value={form.project_id} onChange={(e) => setForm({ ...form, project_id: e.target.value })} required>
                                    <option value="">Selectionner</option>
                                    {projects.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
                                </select>
                            </label>
                            <label>Code<input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} required /></label>
                            <label className="span-2">Nom<input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></label>
                            <label>Type
                                <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
                                    <option value="quantitative">Quantitatif</option>
                                    <option value="qualitative">Qualitatif</option>
                                </select>
                            </label>
                            <label>Unite<input value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} /></label>
                            <label>Baseline<input type="number" step="0.01" value={form.baseline_value} onChange={(e) => setForm({ ...form, baseline_value: e.target.value })} /></label>
                            <label>Cible<input type="number" step="0.01" value={form.target_value} onChange={(e) => setForm({ ...form, target_value: e.target.value })} /></label>
                            <label>Frequence<input value={form.frequency} onChange={(e) => setForm({ ...form, frequency: e.target.value })} /></label>
                            <label className="span-2">Definition
                                <textarea value={form.definition} onChange={(e) => setForm({ ...form, definition: e.target.value })} rows={3} required />
                            </label>
                        </div>
                        <div className="drawer-actions">
                            <Button type="button" variant="ghost" onClick={() => setEditing(false)} disabled={busy}>Annuler</Button>
                            <Button loading={busy}>Enregistrer</Button>
                        </div>
                    </form>
                )}

                {!loading && indicator && !editing && (
                    <div className="drawer-body">
                        <div className="drawer-grid">
                            <div><small>Projet</small><strong>{indicator.project?.title || '—'}</strong></div>
                            <div><small>Type</small><strong>{indicator.type}</strong></div>
                            <div><small>Unite</small><strong>{indicator.unit || '—'}</strong></div>
                            <div><small>Cible</small><strong>{formatNumber(indicator.target_value)}</strong></div>
                            <div><small>Baseline</small><strong>{formatNumber(indicator.baseline_value)}</strong></div>
                            <div><small>Frequence</small><strong>{indicator.frequency || '—'}</strong></div>
                        </div>
                        {indicator.definition && (
                            <section className="drawer-relation">
                                <div className="drawer-relation-head"><h4>Definition</h4></div>
                                <p className="muted">{indicator.definition}</p>
                            </section>
                        )}

                        <section className="drawer-relation">
                            <div className="drawer-relation-head">
                                <h4>Realisations</h4>
                                <span>{indicator.achievements?.length || indicator.achievements_count || 0}</span>
                            </div>
                            {canCreate && (
                                <div style={{ marginBottom: 10 }}>
                                    <Button type="button" size="sm" variant={achievementOpen ? 'ghost' : 'primary'} onClick={() => setAchievementOpen((v) => !v)}>
                                        {achievementOpen ? 'Fermer' : 'Ajouter une realisation'}
                                    </Button>
                                </div>
                            )}
                            {achievementOpen && (
                                <form className="hr-inline-form" onSubmit={submitAchievement}>
                                    <label>Periode<input value={achievementForm.period} onChange={(e) => setAchievementForm({ ...achievementForm, period: e.target.value })} required placeholder="2026-T1" /></label>
                                    <label>Valeur<input type="number" step="0.01" value={achievementForm.achieved_value} onChange={(e) => setAchievementForm({ ...achievementForm, achieved_value: e.target.value })} required /></label>
                                    <label>Date<input type="date" value={achievementForm.reported_at} onChange={(e) => setAchievementForm({ ...achievementForm, reported_at: e.target.value })} required /></label>
                                    <label>Localisation
                                        <select value={achievementForm.location_id} onChange={(e) => setAchievementForm({ ...achievementForm, location_id: e.target.value })}>
                                            <option value="">—</option>
                                            {locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                                        </select>
                                    </label>
                                    <label className="span-2">Commentaire
                                        <textarea value={achievementForm.comments} onChange={(e) => setAchievementForm({ ...achievementForm, comments: e.target.value })} rows={2} />
                                    </label>
                                    <div className="hr-inline-form-actions"><Button loading={busy}>Enregistrer</Button></div>
                                </form>
                            )}
                            {(indicator.achievements || []).length === 0 ? (
                                <p className="muted">Aucune realisation.</p>
                            ) : (
                                <ul>
                                    {(indicator.achievements || []).slice(0, 12).map((item) => (
                                        <li key={item.id}>
                                            {item.period} · {formatNumber(item.achieved_value)} · {formatDate(item.reported_at)}
                                            {item.location?.name ? ` · ${item.location.name}` : ''}
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </section>

                        <section className="drawer-relation">
                            <div className="drawer-relation-head">
                                <h4>Cibles periodiques</h4>
                                <span>{indicator.targets?.length || indicator.targets_count || 0}</span>
                            </div>
                            {canCreate && (
                                <div style={{ marginBottom: 10 }}>
                                    <Button type="button" size="sm" variant={targetOpen ? 'ghost' : 'primary'} onClick={() => setTargetOpen((v) => !v)}>
                                        {targetOpen ? 'Fermer' : 'Ajouter une cible'}
                                    </Button>
                                </div>
                            )}
                            {targetOpen && (
                                <form className="hr-inline-form" onSubmit={submitTarget}>
                                    <label>Periode<input value={targetForm.period} onChange={(e) => setTargetForm({ ...targetForm, period: e.target.value })} required placeholder="2026-T1" /></label>
                                    <label>Cible<input type="number" step="0.01" value={targetForm.target_value} onChange={(e) => setTargetForm({ ...targetForm, target_value: e.target.value })} required /></label>
                                    <label>Localisation
                                        <select value={targetForm.location_id} onChange={(e) => setTargetForm({ ...targetForm, location_id: e.target.value })}>
                                            <option value="">—</option>
                                            {locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                                        </select>
                                    </label>
                                    <div className="hr-inline-form-actions"><Button loading={busy}>Enregistrer</Button></div>
                                </form>
                            )}
                            {(indicator.targets || []).length === 0 ? (
                                <p className="muted">Aucune cible periodique.</p>
                            ) : (
                                <ul>
                                    {(indicator.targets || []).map((item) => (
                                        <li key={item.id}>
                                            {item.period} · {formatNumber(item.target_value)}
                                            {item.location?.name ? ` · ${item.location.name}` : ''}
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

export default function MealPage() {
    const { section = 'overview' } = useParams();
    const config = resolveResourceConfig('meal');
    const { auth } = useAuth();
    const toast = useToast();
    const navigate = useNavigate();

    const [overview, setOverview] = useState(null);
    const [locations, setLocations] = useState([]);
    const [projects, setProjects] = useState([]);
    const [indicators, setIndicators] = useState([]);
    const [achievements, setAchievements] = useState([]);
    const [targets, setTargets] = useState([]);
    const [loading, setLoading] = useState(true);
    const [loadingList, setLoadingList] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState('');
    const [search, setSearch] = useState('');
    const [typeFilter, setTypeFilter] = useState('');
    const [projectFilter, setProjectFilter] = useState('');
    const [createMode, setCreateMode] = useState('indicator');
    const [form, setForm] = useState(emptyIndicatorForm);
    const [achievementForm, setAchievementForm] = useState(emptyAchievementForm);
    const [targetForm, setTargetForm] = useState(emptyTargetForm);
    const [detail, setDetail] = useState(null);
    const [detailLoading, setDetailLoading] = useState(false);

    const canCreate = can(auth, 'meal', 'create');
    const canUpdate = can(auth, 'meal', 'update');
    const canDelete = can(auth, 'meal', 'delete');

    const availableSections = useMemo(() => {
        const items = ['overview', 'records', 'achievements', 'targets'];
        if (canCreate) items.push('create');
        if (can(auth, 'meal', 'export')) items.push('exports');
        return items;
    }, [auth, canCreate]);

    const loadOverview = useCallback(async () => {
        setLoading(true);
        setError('');
        try {
            const [summary, locationResponse] = await Promise.all([
                api('/v1/meal/summary'),
                api('/locations').catch(() => ({ locations: [] })),
            ]);
            setOverview(summary);
            setLocations(locationResponse.locations || []);
            setProjects(summary.projects || []);
        } catch (requestError) {
            setError(validationSummary(requestError));
        } finally {
            setLoading(false);
        }
    }, []);

    const loadIndicators = useCallback(async (opts = {}) => {
        setLoadingList(true);
        try {
            const params = new URLSearchParams({ per_page: '50' });
            if (search.trim()) params.set('search', search.trim());
            if (typeFilter) params.set('type', typeFilter);
            if (projectFilter) params.set('project_id', projectFilter);
            if (opts.withoutAchievements) params.set('without_achievements', '1');
            const response = await api(`/v1/meal/indicators?${params}`);
            setIndicators(response.indicators || []);
        } catch (requestError) {
            toast.error(validationSummary(requestError));
            setIndicators([]);
        } finally {
            setLoadingList(false);
        }
    }, [search, typeFilter, projectFilter, toast]);

    const loadAchievements = useCallback(async () => {
        setLoadingList(true);
        try {
            const params = new URLSearchParams({ per_page: '50' });
            if (search.trim()) params.set('search', search.trim());
            if (projectFilter) params.set('project_id', projectFilter);
            const response = await api(`/v1/meal/achievements?${params}`);
            setAchievements(response.achievements || []);
        } catch (requestError) {
            toast.error(validationSummary(requestError));
            setAchievements([]);
        } finally {
            setLoadingList(false);
        }
    }, [search, projectFilter, toast]);

    const loadTargets = useCallback(async () => {
        setLoadingList(true);
        try {
            const params = new URLSearchParams({ per_page: '50' });
            if (search.trim()) params.set('search', search.trim());
            if (projectFilter) params.set('project_id', projectFilter);
            const response = await api(`/v1/meal/targets?${params}`);
            setTargets(response.targets || []);
        } catch (requestError) {
            toast.error(validationSummary(requestError));
            setTargets([]);
        } finally {
            setLoadingList(false);
        }
    }, [search, projectFilter, toast]);

    useEffect(() => { loadOverview(); }, [loadOverview]);
    useEffect(() => { setSearch(''); setTypeFilter(''); setProjectFilter(''); }, [section]);

    useEffect(() => {
        if (![...LIST_SECTIONS, 'create'].includes(section)) return undefined;
        const timer = setTimeout(() => {
            if (section === 'records' || section === 'exports' || section === 'create') loadIndicators();
            if (section === 'achievements') loadAchievements();
            if (section === 'targets') loadTargets();
        }, 250);
        return () => clearTimeout(timer);
    }, [section, search, typeFilter, projectFilter, loadIndicators, loadAchievements, loadTargets]);

    if (!SECTIONS.includes(section) || !availableSections.includes(section)) {
        return <Navigate to="/modules/meal/overview" replace />;
    }

    const summary = overview?.summary || {};
    const statistics = overview?.statistics || {};

    async function openIndicator(item) {
        setDetailLoading(true);
        setDetail(item);
        try {
            const response = await api(`/v1/meal/indicators/${item.id}`);
            setDetail(response.indicator || item);
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        } finally {
            setDetailLoading(false);
        }
    }

    async function saveIndicator(payload) {
        if (!detail?.id) return;
        setSubmitting(true);
        try {
            const response = await api(`/v1/meal/indicators/${detail.id}`, { method: 'PUT', body: payload });
            setDetail(response.indicator || { ...detail, ...payload });
            toast.success('Indicateur mis a jour.');
            await loadOverview();
            if (['records', 'exports'].includes(section)) await loadIndicators();
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        } finally {
            setSubmitting(false);
        }
    }

    async function deleteIndicator(item) {
        if (!canDelete) return;
        if (!window.confirm(`Supprimer l'indicateur « ${item.name} » ?`)) return;
        try {
            await api(`/v1/meal/indicators/${item.id}`, { method: 'DELETE' });
            toast.success('Indicateur supprime.');
            if (detail?.id === item.id) setDetail(null);
            await loadOverview();
            await loadIndicators();
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        }
    }

    async function addAchievement(payload) {
        if (!detail?.id) return;
        setSubmitting(true);
        try {
            await api(`/v1/meal/indicators/${detail.id}/achievements`, { method: 'POST', body: payload });
            toast.success('Realisation ajoutee.');
            await openIndicator(detail);
            await loadOverview();
            if (section === 'achievements') await loadAchievements();
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        } finally {
            setSubmitting(false);
        }
    }

    async function addTarget(payload) {
        setSubmitting(true);
        try {
            await api('/v1/meal/targets', { method: 'POST', body: payload });
            toast.success('Cible ajoutee.');
            if (detail?.id) await openIndicator(detail);
            await loadOverview();
            if (section === 'targets') await loadTargets();
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        } finally {
            setSubmitting(false);
        }
    }

    async function deleteAchievement(item) {
        if (!canDelete) return;
        if (!window.confirm('Supprimer cette realisation ?')) return;
        try {
            await api(`/v1/meal/achievements/${item.id}`, { method: 'DELETE' });
            toast.success('Realisation supprimee.');
            await loadOverview();
            await loadAchievements();
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        }
    }

    async function deleteTarget(item) {
        if (!canDelete) return;
        if (!window.confirm('Supprimer cette cible ?')) return;
        try {
            await api(`/v1/meal/targets/${item.id}`, { method: 'DELETE' });
            toast.success('Cible supprimee.');
            await loadOverview();
            await loadTargets();
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        }
    }

    async function submitIndicator(event) {
        event.preventDefault();
        setSubmitting(true);
        try {
            await api('/v1/meal/indicators', {
                method: 'POST',
                body: {
                    ...form,
                    baseline_value: form.baseline_value === '' ? null : Number(form.baseline_value),
                    target_value: form.target_value === '' ? null : Number(form.target_value),
                    unit: form.unit || null,
                    frequency: form.frequency || null,
                },
            });
            toast.success('Indicateur cree.');
            setForm(emptyIndicatorForm());
            await loadOverview();
            navigate('/modules/meal/records');
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        } finally {
            setSubmitting(false);
        }
    }

    async function submitAchievementCreate(event) {
        event.preventDefault();
        setSubmitting(true);
        try {
            await api(`/v1/meal/indicators/${achievementForm.indicator_id}/achievements`, {
                method: 'POST',
                body: {
                    period: achievementForm.period,
                    achieved_value: Number(achievementForm.achieved_value),
                    reported_at: achievementForm.reported_at,
                    location_id: achievementForm.location_id || null,
                    comments: achievementForm.comments || null,
                },
            });
            toast.success('Realisation creee.');
            setAchievementForm(emptyAchievementForm());
            await loadOverview();
            navigate('/modules/meal/achievements');
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        } finally {
            setSubmitting(false);
        }
    }

    async function submitTargetCreate(event) {
        event.preventDefault();
        setSubmitting(true);
        try {
            await api('/v1/meal/targets', {
                method: 'POST',
                body: {
                    indicator_id: targetForm.indicator_id,
                    period: targetForm.period,
                    target_value: Number(targetForm.target_value),
                    location_id: targetForm.location_id || null,
                },
            });
            toast.success('Cible creee.');
            setTargetForm(emptyTargetForm());
            await loadOverview();
            navigate('/modules/meal/targets');
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        } finally {
            setSubmitting(false);
        }
    }

    function openExport(format) {
        window.open(`/api/v1/exports/meal/${format}`, '_blank', 'noopener,noreferrer');
    }

    const createSubmit = {
        indicator: submitIndicator,
        achievement: submitAchievementCreate,
        target: submitTargetCreate,
    }[createMode];

    return (
        <ResourceShell
            config={config}
            auth={auth}
            section={section}
            stats={summary}
            metaRight={(
                <>
                    <span className="role-chip">{summary.indicators_total ?? 0} indicateurs</span>
                    <small>{summary.achievement_rate ?? 0}% atteinte</small>
                </>
            )}
        >
            {error && <p className="form-error" role="alert">{error}</p>}
            {(loading || loadingList) && <p className="loading">Chargement MEAL...</p>}

            {!loading && section === 'overview' && (
                <>
                    <ResourceActionGrid
                        config={config}
                        auth={auth}
                        counts={{
                            records: summary.indicators_total || 0,
                            achievements: summary.achievements_total || 0,
                            targets: summary.targets_total || 0,
                            rate: summary.achievement_rate || 0,
                            withoutData: summary.without_achievements || 0,
                        }}
                    />
                    <section className="hr-alert-grid" aria-label="Alertes MEAL">
                        <article>
                            <strong>{summary.indicators_total ?? 0}</strong>
                            <span>Indicateurs</span>
                        </article>
                        <article className="tone-success">
                            <strong>{summary.achievement_rate ?? 0}%</strong>
                            <span>Taux d'atteinte</span>
                        </article>
                        <article>
                            <strong>{summary.achievements_total ?? 0}</strong>
                            <span>Realisations</span>
                        </article>
                        <article>
                            <strong>{summary.targets_total ?? 0}</strong>
                            <span>Cibles periodiques</span>
                        </article>
                        <article className={(summary.without_achievements || 0) > 0 ? 'tone-warning' : undefined}>
                            <strong>{summary.without_achievements ?? 0}</strong>
                            <span>Sans donnee</span>
                        </article>
                        <article>
                            <strong>{summary.projects_covered ?? 0}</strong>
                            <span>Projets couverts</span>
                        </article>
                    </section>

                    {Array.isArray(statistics.indicators_without_data) && statistics.indicators_without_data.length > 0 && (
                        <section className="admin-directory-card hr-overview-list">
                            <div className="admin-form-section-head">
                                <strong>Indicateurs sans realisation</strong>
                                <small><Link to="/modules/meal/records">Ouvrir Indicateurs</Link></small>
                            </div>
                            <ul>
                                {statistics.indicators_without_data.slice(0, 8).map((item) => (
                                    <li key={item.id}>
                                        <button type="button" className="linkish" onClick={() => openIndicator(item)}>{item.code} · {item.name}</button>
                                        <span>{item.project?.title || '—'}</span>
                                    </li>
                                ))}
                            </ul>
                        </section>
                    )}

                    {Array.isArray(statistics.recent_achievements) && statistics.recent_achievements.length > 0 && (
                        <section className="admin-directory-card hr-overview-list">
                            <div className="admin-form-section-head">
                                <strong>Dernieres realisations</strong>
                                <small><Link to="/modules/meal/achievements">Voir toutes</Link></small>
                            </div>
                            <ul>
                                {statistics.recent_achievements.slice(0, 8).map((item) => (
                                    <li key={item.id}>
                                        <button
                                            type="button"
                                            className="linkish"
                                            onClick={() => item.indicator && openIndicator(item.indicator)}
                                        >
                                            {item.indicator?.code || 'IND'} · {formatNumber(item.achieved_value)}
                                        </button>
                                        <span>{item.period} · {formatDate(item.reported_at)}</span>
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
                            <strong>{section === 'exports' ? 'Exports MEAL' : 'Indicateurs'}</strong>
                            <small>{indicators.length} resultat(s)</small>
                        </div>
                        <div className="table-header-actions">
                            {section === 'exports' && can(auth, 'meal', 'export') && (
                                <>
                                    <button className="ghost-button button-sm" type="button" onClick={() => openExport('pdf')}>PDF</button>
                                    <button className="primary-button button-sm" type="button" onClick={() => openExport('excel')}>Excel</button>
                                </>
                            )}
                            {section === 'records' && canCreate && (
                                <Link className="primary-button button-sm" to="/modules/meal/create">Nouveau</Link>
                            )}
                        </div>
                    </div>
                    <div className="roles-toolbar" style={{ margin: 16, boxShadow: 'none' }}>
                        <div className="roles-search">
                            <label htmlFor="meal-search">Rechercher</label>
                            <input id="meal-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Code, nom, definition..." />
                        </div>
                        <div className="roles-search">
                            <label htmlFor="meal-type">Type</label>
                            <select id="meal-type" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
                                <option value="">Tous</option>
                                <option value="quantitative">Quantitatif</option>
                                <option value="qualitative">Qualitatif</option>
                            </select>
                        </div>
                        <div className="roles-search">
                            <label htmlFor="meal-project">Projet</label>
                            <select id="meal-project" value={projectFilter} onChange={(e) => setProjectFilter(e.target.value)}>
                                <option value="">Tous</option>
                                {projects.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
                            </select>
                        </div>
                    </div>
                    {indicators.length === 0 ? (
                        <ResourceEmpty title="Aucun indicateur" text="Creez un premier indicateur MEAL." actionTo={canCreate ? '/modules/meal/create' : null} actionLabel="Creer" />
                    ) : (
                        <div className="admin-directory-list">
                            {indicators.map((item) => (
                                <article className="admin-person-row resource-record-row has-actions" key={item.id}>
                                    <div className="admin-person-identity">
                                        <b className="tone-manager">IN</b>
                                        <div>
                                            <strong>{item.code} · {item.name}</strong>
                                            <small>{item.project?.title || '—'} · {item.frequency || 'sans frequence'}</small>
                                        </div>
                                    </div>
                                    <div className="admin-person-meta">
                                        <span>Cible {formatNumber(item.target_value)}</span>
                                        <small>{item.unit || '—'}</small>
                                    </div>
                                    <div className="admin-person-meta">
                                        <span>{item.achievements_count ?? 0} real.</span>
                                        <small>{item.targets_count ?? 0} cibles</small>
                                    </div>
                                    <div className="admin-person-status">
                                        <i className={`status-pill ${statusTone(item.type)}`}>{item.type}</i>
                                    </div>
                                    <div className="table-actions registry-row-actions">
                                        <button type="button" className="ghost-button button-sm" onClick={() => openIndicator(item)}>Voir</button>
                                        {canDelete && section === 'records' && (
                                            <button type="button" className="danger-button button-sm" onClick={() => deleteIndicator(item)}>Suppr.</button>
                                        )}
                                    </div>
                                </article>
                            ))}
                        </div>
                    )}
                </section>
            )}

            {!loading && !loadingList && section === 'achievements' && (
                <section className="admin-directory-card">
                    <div className="admin-directory-head">
                        <div>
                            <strong>Realisations</strong>
                            <small>{achievements.length} resultat(s)</small>
                        </div>
                        <div className="table-header-actions">
                            {canCreate && (
                                <Button type="button" size="sm" onClick={() => { setCreateMode('achievement'); navigate('/modules/meal/create'); }}>Nouvelle realisation</Button>
                            )}
                        </div>
                    </div>
                    <div className="roles-toolbar" style={{ margin: 16, boxShadow: 'none' }}>
                        <div className="roles-search">
                            <label htmlFor="ach-search">Rechercher</label>
                            <input id="ach-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Periode, commentaire..." />
                        </div>
                        <div className="roles-search">
                            <label htmlFor="ach-project">Projet</label>
                            <select id="ach-project" value={projectFilter} onChange={(e) => setProjectFilter(e.target.value)}>
                                <option value="">Tous</option>
                                {projects.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
                            </select>
                        </div>
                    </div>
                    {achievements.length === 0 ? (
                        <ResourceEmpty title="Aucune realisation" text="Saisissez les valeurs atteintes par periode." actionTo={canCreate ? '/modules/meal/create' : null} actionLabel="Creer" />
                    ) : (
                        <div className="admin-directory-list">
                            {achievements.map((item) => (
                                <article className="admin-person-row resource-record-row has-actions" key={item.id}>
                                    <div className="admin-person-identity">
                                        <b className="tone-agent">RE</b>
                                        <div>
                                            <strong>{item.indicator?.code || 'IND'} · {formatNumber(item.achieved_value)}</strong>
                                            <small>{item.indicator?.name || '—'} · {item.indicator?.project?.title || '—'}</small>
                                        </div>
                                    </div>
                                    <div className="admin-person-meta">
                                        <span>{item.period}</span>
                                        <small>{formatDate(item.reported_at)}</small>
                                    </div>
                                    <div className="admin-person-meta">
                                        <span>{item.location?.name || '—'}</span>
                                        <small>Localisation</small>
                                    </div>
                                    <div className="table-actions registry-row-actions">
                                        {item.indicator && (
                                            <button type="button" className="ghost-button button-sm" onClick={() => openIndicator(item.indicator)}>Indicateur</button>
                                        )}
                                        {canDelete && (
                                            <button type="button" className="danger-button button-sm" onClick={() => deleteAchievement(item)}>Suppr.</button>
                                        )}
                                    </div>
                                </article>
                            ))}
                        </div>
                    )}
                </section>
            )}

            {!loading && !loadingList && section === 'targets' && (
                <section className="admin-directory-card">
                    <div className="admin-directory-head">
                        <div>
                            <strong>Cibles periodiques</strong>
                            <small>{targets.length} resultat(s)</small>
                        </div>
                        <div className="table-header-actions">
                            {canCreate && (
                                <Button type="button" size="sm" onClick={() => { setCreateMode('target'); navigate('/modules/meal/create'); }}>Nouvelle cible</Button>
                            )}
                        </div>
                    </div>
                    <div className="roles-toolbar" style={{ margin: 16, boxShadow: 'none' }}>
                        <div className="roles-search">
                            <label htmlFor="tg-search">Rechercher</label>
                            <input id="tg-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Periode..." />
                        </div>
                        <div className="roles-search">
                            <label htmlFor="tg-project">Projet</label>
                            <select id="tg-project" value={projectFilter} onChange={(e) => setProjectFilter(e.target.value)}>
                                <option value="">Tous</option>
                                {projects.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
                            </select>
                        </div>
                    </div>
                    {targets.length === 0 ? (
                        <ResourceEmpty title="Aucune cible" text="Planifiez les cibles par periode et localisation." actionTo={canCreate ? '/modules/meal/create' : null} actionLabel="Creer" />
                    ) : (
                        <div className="admin-directory-list">
                            {targets.map((item) => (
                                <article className="admin-person-row resource-record-row has-actions" key={item.id}>
                                    <div className="admin-person-identity">
                                        <b className="tone-manager">CI</b>
                                        <div>
                                            <strong>{item.indicator?.code || 'IND'} · {formatNumber(item.target_value)}</strong>
                                            <small>{item.indicator?.name || '—'} · {item.indicator?.project?.title || '—'}</small>
                                        </div>
                                    </div>
                                    <div className="admin-person-meta">
                                        <span>{item.period}</span>
                                        <small>Periode</small>
                                    </div>
                                    <div className="admin-person-meta">
                                        <span>{item.location?.name || '—'}</span>
                                        <small>Localisation</small>
                                    </div>
                                    <div className="table-actions registry-row-actions">
                                        {item.indicator && (
                                            <button type="button" className="ghost-button button-sm" onClick={() => openIndicator(item.indicator)}>Indicateur</button>
                                        )}
                                        {canDelete && (
                                            <button type="button" className="danger-button button-sm" onClick={() => deleteTarget(item)}>Suppr.</button>
                                        )}
                                    </div>
                                </article>
                            ))}
                        </div>
                    )}
                </section>
            )}

            {!loading && section === 'create' && canCreate && (
                <form className="admin-create-page" onSubmit={createSubmit}>
                    <div className="roles-domain-tabs" style={{ marginBottom: 4 }}>
                        <button type="button" className={createMode === 'indicator' ? 'active' : undefined} onClick={() => setCreateMode('indicator')}>Indicateur</button>
                        <button type="button" className={createMode === 'achievement' ? 'active' : undefined} onClick={() => setCreateMode('achievement')}>Realisation</button>
                        <button type="button" className={createMode === 'target' ? 'active' : undefined} onClick={() => setCreateMode('target')}>Cible</button>
                    </div>
                    <section className="admin-form-card">
                        <div className="admin-form-section">
                            <div className="admin-form-section-head">
                                <strong>
                                    {createMode === 'indicator' && 'Nouvel indicateur'}
                                    {createMode === 'achievement' && 'Nouvelle realisation'}
                                    {createMode === 'target' && 'Nouvelle cible'}
                                </strong>
                                <small>Cadre de suivi & evaluation des programmes.</small>
                            </div>
                            <div className="admin-form-grid">
                                {createMode === 'indicator' && (
                                    <>
                                        <label>Projet
                                            <select value={form.project_id} onChange={(e) => setForm({ ...form, project_id: e.target.value })} required>
                                                <option value="">Selectionner</option>
                                                {projects.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
                                            </select>
                                        </label>
                                        <label>Code<input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} required /></label>
                                        <label className="span-2">Nom<input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></label>
                                        <label>Type
                                            <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
                                                <option value="quantitative">Quantitatif</option>
                                                <option value="qualitative">Qualitatif</option>
                                            </select>
                                        </label>
                                        <label>Unite<input value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} /></label>
                                        <label>Baseline<input type="number" step="0.01" value={form.baseline_value} onChange={(e) => setForm({ ...form, baseline_value: e.target.value })} /></label>
                                        <label>Cible<input type="number" step="0.01" value={form.target_value} onChange={(e) => setForm({ ...form, target_value: e.target.value })} /></label>
                                        <label>Frequence<input value={form.frequency} onChange={(e) => setForm({ ...form, frequency: e.target.value })} /></label>
                                        <label className="span-2">Definition
                                            <textarea value={form.definition} onChange={(e) => setForm({ ...form, definition: e.target.value })} rows={3} required />
                                        </label>
                                    </>
                                )}
                                {createMode === 'achievement' && (
                                    <>
                                        <label className="span-2">Indicateur
                                            <select value={achievementForm.indicator_id} onChange={(e) => setAchievementForm({ ...achievementForm, indicator_id: e.target.value })} required>
                                                <option value="">Selectionner</option>
                                                {indicators.map((i) => <option key={i.id} value={i.id}>{i.code} · {i.name}</option>)}
                                            </select>
                                        </label>
                                        <label>Periode<input value={achievementForm.period} onChange={(e) => setAchievementForm({ ...achievementForm, period: e.target.value })} required placeholder="2026-T1" /></label>
                                        <label>Valeur atteinte<input type="number" step="0.01" value={achievementForm.achieved_value} onChange={(e) => setAchievementForm({ ...achievementForm, achieved_value: e.target.value })} required /></label>
                                        <label>Date de rapport<input type="date" value={achievementForm.reported_at} onChange={(e) => setAchievementForm({ ...achievementForm, reported_at: e.target.value })} required /></label>
                                        <label>Localisation
                                            <select value={achievementForm.location_id} onChange={(e) => setAchievementForm({ ...achievementForm, location_id: e.target.value })}>
                                                <option value="">—</option>
                                                {locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                                            </select>
                                        </label>
                                        <label className="span-2">Commentaire
                                            <textarea value={achievementForm.comments} onChange={(e) => setAchievementForm({ ...achievementForm, comments: e.target.value })} rows={2} />
                                        </label>
                                    </>
                                )}
                                {createMode === 'target' && (
                                    <>
                                        <label className="span-2">Indicateur
                                            <select value={targetForm.indicator_id} onChange={(e) => setTargetForm({ ...targetForm, indicator_id: e.target.value })} required>
                                                <option value="">Selectionner</option>
                                                {indicators.map((i) => <option key={i.id} value={i.id}>{i.code} · {i.name}</option>)}
                                            </select>
                                        </label>
                                        <label>Periode<input value={targetForm.period} onChange={(e) => setTargetForm({ ...targetForm, period: e.target.value })} required placeholder="2026-T1" /></label>
                                        <label>Valeur cible<input type="number" step="0.01" value={targetForm.target_value} onChange={(e) => setTargetForm({ ...targetForm, target_value: e.target.value })} required /></label>
                                        <label>Localisation
                                            <select value={targetForm.location_id} onChange={(e) => setTargetForm({ ...targetForm, location_id: e.target.value })}>
                                                <option value="">—</option>
                                                {locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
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
                            <small>MEAL · {createMode}</small>
                        </div>
                        <div className="roles-savebar-actions">
                            <Button type="button" variant="ghost" onClick={() => navigate('/modules/meal/records')} disabled={submitting}>Annuler</Button>
                            <Button loading={submitting}>Enregistrer</Button>
                        </div>
                    </div>
                </form>
            )}

            <IndicatorDrawer
                open={Boolean(detail)}
                indicator={detail}
                loading={detailLoading}
                projects={projects}
                locations={locations}
                canEdit={canUpdate}
                canCreate={canCreate}
                busy={submitting}
                onClose={() => setDetail(null)}
                onSave={saveIndicator}
                onAddAchievement={addAchievement}
                onAddTarget={addTarget}
            />
        </ResourceShell>
    );
}
