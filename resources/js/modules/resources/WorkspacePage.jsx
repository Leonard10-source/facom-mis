import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { api, validationSummary } from '../../api/client';
import { RegistryDrawer } from '../../components/shared/RegistryDrawer';
import { Button } from '../../components/ui/Button';
import { useToast } from '../../components/ui/ToastProvider';
import { useAuth } from '../../hooks/useAuth';
import { buildExportQuery, can, displayRecordTitle } from '../../utils/permissions';
import { resolveCrudPaths, resolveWorkspaceConfig } from './resourceConfigs';
import { ResourceActionGrid, ResourceEmpty, ResourceShell } from './ResourceShell';

const SECTIONS = ['overview', 'records', 'create', 'exports'];

function formatDate(value) {
    if (!value) return '—';
    return new Date(value).toLocaleString('fr-FR');
}

function statusTone(value) {
    const text = String(value || '').toLowerCase();
    if (['active', 'approved', 'published', 'available', 'validated', 'completed', 'granted', 'success'].some((t) => text.includes(t))) return 'success';
    if (['rejected', 'cancelled', 'critical', 'failed', 'lost', 'closed', 'refused'].some((t) => text.includes(t))) return 'danger';
    if (['pending', 'draft', 'submitted', 'open', 'medium', 'warning', 'investigating'].some((t) => text.includes(t))) return 'warning';
    return 'soft';
}

function extractPagination(response) {
    const source = response?.pagination || response?.meta || {};
    return {
        page: Number(source.page || source.current_page || 1),
        last_page: Number(source.last_page || 1),
        per_page: Number(source.per_page || 25),
        total: Number(source.total || 0),
    };
}

function recordStatus(item) {
    return item.workflow_status || item.status || item.consent_status || item.severity || item.priority || '—';
}

function recordSubtitle(item) {
    return item.code
        || item.email
        || item.category
        || item.type
        || item.layer_type
        || item.device_uuid
        || item.module_key
        || item.location?.name
        || item.project?.title
        || '—';
}

export default function WorkspacePage({ menuKey: forcedKey }) {
    const params = useParams();
    const menuKey = forcedKey || params.menuKey;
    const section = params.section || 'overview';
    const config = resolveWorkspaceConfig(menuKey);
    const { auth } = useAuth();
    const toast = useToast();
    const navigate = useNavigate();

    const [data, setData] = useState(null);
    const [records, setRecords] = useState([]);
    const [pagination, setPagination] = useState({ page: 1, last_page: 1, per_page: 25, total: 0 });
    const [page, setPage] = useState(1);
    const [locations, setLocations] = useState([]);
    const [projects, setProjects] = useState([]);
    const [loading, setLoading] = useState(true);
    const [loadingRecords, setLoadingRecords] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState('');
    const [search, setSearch] = useState('');
    const [form, setForm] = useState({});
    const [detail, setDetail] = useState(null);
    const [editing, setEditing] = useState(false);
    const searchTimer = useRef(null);

    const crud = useMemo(() => resolveCrudPaths(menuKey), [menuKey]);
    const canUpdate = can(auth, menuKey, 'update');
    const canDelete = can(auth, menuKey, 'delete');

    const availableSections = useMemo(() => {
        const items = ['overview', 'records'];
        if (can(auth, menuKey, 'create') && config?.createPath) items.push('create');
        if (can(auth, menuKey, 'export')) items.push('exports');
        return items;
    }, [auth, menuKey, config]);

    const resetForm = useCallback(() => {
        setForm({ ...(config?.defaults || {}) });
    }, [config]);

    const loadLookups = useCallback(async () => {
        const [locationResponse, projectResponse] = await Promise.all([
            api('/locations').catch(() => ({ locations: [] })),
            api('/v1/projects?per_page=100').catch(() => ({ projects: [] })),
        ]);
        setLocations(locationResponse.locations || []);
        setProjects(projectResponse.projects || []);
    }, []);

    const loadOverview = useCallback(async () => {
        if (!config) return;
        setLoading(true);
        setError('');
        try {
            if (config.listEndpoint) {
                const response = await api(`${config.listEndpoint}?per_page=25&page=1`);
                const items = response[config.collection] || [];
                const meta = extractPagination(response);
                setData({
                    summary: {
                        total: meta.total,
                        active: items.filter((item) => ['active', 'approved', 'granted'].includes(String(item.status || item.workflow_status || ''))).length,
                        page: meta.page,
                        last_page: meta.last_page,
                    },
                    [config.collection]: items,
                    pagination: meta,
                });
                setRecords(items);
                setPagination(meta);
            } else {
                const response = await api(config.endpoint);
                setData(response);
                setRecords(Array.isArray(response[config.collection]) ? response[config.collection] : []);
            }
        } catch (requestError) {
            setError(validationSummary(requestError));
        } finally {
            setLoading(false);
        }
    }, [config]);

    const loadRecords = useCallback(async (nextPage = page, nextSearch = search) => {
        if (!config) return;

        if (!config.listEndpoint) {
            const needle = nextSearch.trim().toLowerCase();
            const source = Array.isArray(data?.[config.collection]) ? data[config.collection] : [];
            setRecords(needle ? source.filter((item) => JSON.stringify(item).toLowerCase().includes(needle)) : source);
            return;
        }

        setLoadingRecords(true);
        setError('');
        try {
            const query = buildExportQuery({
                page: nextPage,
                per_page: 25,
                search: nextSearch || undefined,
            });
            const response = await api(`${config.listEndpoint}${query}`);
            setRecords(response[config.collection] || []);
            setPagination(extractPagination(response));
        } catch (requestError) {
            setError(validationSummary(requestError));
            setRecords([]);
        } finally {
            setLoadingRecords(false);
        }
    }, [config, page, search, data]);

    useEffect(() => {
        resetForm();
        setSearch('');
        setPage(1);
        loadLookups();
        loadOverview();
    }, [menuKey, loadLookups, loadOverview, resetForm]);

    useEffect(() => {
        if (!['records', 'exports'].includes(section)) return undefined;
        if (config?.listEndpoint) loadRecords(page, search);
        else if (data) loadRecords(page, search);
        return undefined;
    }, [section, page, menuKey]); // eslint-disable-line react-hooks/exhaustive-deps

    if (!config || config.specialized) {
        return <Navigate to="/dashboard" replace />;
    }

    if (!SECTIONS.includes(section) || !availableSections.includes(section)) {
        return <Navigate to={`/modules/${menuKey}/overview`} replace />;
    }

    const summary = data?.summary || {};

    function onSearchChange(value) {
        setSearch(value);
        setPage(1);
        if (searchTimer.current) clearTimeout(searchTimer.current);
        searchTimer.current = setTimeout(() => loadRecords(1, value), 350);
    }

    async function submitCreate(event) {
        event.preventDefault();
        if (!config.createPath) return;
        setSubmitting(true);
        try {
            const payload = { ...form };
            Object.keys(payload).forEach((key) => {
                if (payload[key] === '') payload[key] = null;
            });
            ['planned_budget', 'planned_amount', 'estimated_amount', 'target_value', 'likelihood', 'impact'].forEach((key) => {
                if (payload[key] != null && payload[key] !== '') payload[key] = Number(payload[key]);
            });
            await api(config.createPath, { method: 'POST', body: payload });
            toast.success(`${config.createLabel} cree.`);
            resetForm();
            await loadOverview();
            navigate(`/modules/${menuKey}/records`);
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        } finally {
            setSubmitting(false);
        }
    }

    function openExport(format) {
        const query = config.listEndpoint ? buildExportQuery({ search: search || undefined }) : '';
        window.open(`/api/v1/exports/${config.exportModule}/${format}${query}`, '_blank', 'noopener,noreferrer');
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
            const response = await api(crud.updatePath(detail.id), { method: 'PUT', body: payload });
            const updated = response.record
                || response.session
                || response.asset
                || response.project
                || response.indicator
                || response.beneficiary
                || response.document
                || { ...detail, ...payload };
            setDetail(updated);
            setEditing(false);
            toast.success('Enregistrement mis a jour.');
            await loadOverview();
            if (['records', 'exports'].includes(section)) await loadRecords(page, search);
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
        if (!window.confirm(`Confirmer la suppression de « ${displayRecordTitle(item)} » ?`)) return;

        try {
            const response = await api(crud.deletePath(item.id), { method: 'DELETE' });
            toast.success(response.message || 'Enregistrement supprime.');
            if (detail?.id === item.id) {
                setDetail(null);
                setEditing(false);
            }
            await loadOverview();
            if (['records', 'exports'].includes(section)) {
                const nextPage = records.length === 1 && page > 1 ? page - 1 : page;
                setPage(nextPage);
                await loadRecords(nextPage, search);
            }
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        }
    }

    function fieldOptions(type, options) {
        if (type === 'location') return locations.map((location) => [location.id, location.name]);
        if (type === 'project') return projects.map((project) => [project.id, project.title]);
        return options || [];
    }

    return (
        <ResourceShell
            config={config}
            auth={auth}
            section={section}
            stats={summary}
            metaRight={(
                <>
                    <span className="role-chip">{pagination.total || records.length} registre</span>
                    <small>{config.domain}</small>
                </>
            )}
        >
            {error && <p className="form-error" role="alert">{error}</p>}
            {(loading || loadingRecords) && <p className="loading">Chargement {config.label}...</p>}

            {!loading && section === 'overview' && (
                <ResourceActionGrid config={config} auth={auth} counts={{ records: pagination.total || records.length }} />
            )}

            {!loading && (section === 'records' || section === 'exports') && (
                <section className="admin-directory-card">
                    <div className="admin-directory-head">
                        <div>
                            <strong>{section === 'exports' ? `Exports ${config.label}` : `Registre ${config.label}`}</strong>
                            <small>
                                {config.listEndpoint
                                    ? `${pagination.total} resultat(s) · page ${pagination.page}/${pagination.last_page}`
                                    : `${records.length} resultat(s)`}
                            </small>
                        </div>
                        <div className="table-header-actions">
                            {section === 'exports' && can(auth, menuKey, 'export') && (
                                <>
                                    <button className="ghost-button button-sm" type="button" onClick={() => openExport('pdf')}>PDF</button>
                                    <button className="primary-button button-sm" type="button" onClick={() => openExport('excel')}>Excel</button>
                                </>
                            )}
                            {section === 'records' && can(auth, menuKey, 'create') && config.createPath && (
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
                                onChange={(e) => onSearchChange(e.target.value)}
                                placeholder={`Filtrer les ${config.recordLabel}s...`}
                            />
                        </div>
                    </div>

                    {records.length === 0 ? (
                        <ResourceEmpty
                            title={`Aucun ${config.recordLabel}`}
                            text="Creez une premiere entree pour alimenter le registre."
                            actionTo={can(auth, menuKey, 'create') && config.createPath ? `/modules/${menuKey}/create` : null}
                            actionLabel={config.createLabel}
                        />
                    ) : (
                        <div className="admin-directory-list">
                            {records.map((item) => (
                                <article className="admin-person-row resource-record-row has-actions" key={item.id}>
                                    <div className="admin-person-identity">
                                        <b className={`tone-${config.accent === 'green' ? 'agent' : config.accent === 'red' ? 'admin' : 'manager'}`}>
                                            {(displayRecordTitle(item) || 'R').slice(0, 2).toUpperCase()}
                                        </b>
                                        <div>
                                            <strong>{displayRecordTitle(item)}</strong>
                                            <small>{recordSubtitle(item)}</small>
                                        </div>
                                    </div>
                                    <div className="admin-person-meta">
                                        <span>{item.location?.name || item.project?.title || item.city || '—'}</span>
                                        <small>Contexte</small>
                                    </div>
                                    <div className="admin-person-meta">
                                        <span>{formatDate(item.created_at || item.updated_at || item.starts_at || item.published_at)}</span>
                                        <small>Date</small>
                                    </div>
                                    <div className="admin-person-status">
                                        <i className={`status-pill ${statusTone(recordStatus(item))}`}>{recordStatus(item)}</i>
                                    </div>
                                    <div className="table-actions registry-row-actions">
                                        <button className="ghost-button button-sm" type="button" onClick={() => openRecord(item, false)}>Voir</button>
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

                    {config.listEndpoint && pagination.last_page > 1 && (
                        <div className="pagination-bar">
                            <button className="ghost-button button-sm" type="button" disabled={page <= 1 || loadingRecords} onClick={() => setPage((current) => Math.max(1, current - 1))}>Precedent</button>
                            <span>Page {pagination.page} / {pagination.last_page}</span>
                            <button className="ghost-button button-sm" type="button" disabled={page >= pagination.last_page || loadingRecords} onClick={() => setPage((current) => current + 1)}>Suivant</button>
                        </div>
                    )}
                </section>
            )}

            {!loading && section === 'create' && can(auth, menuKey, 'create') && config.createPath && (
                <form className="admin-create-page" onSubmit={submitCreate}>
                    <section className="admin-form-card">
                        <div className="admin-form-section">
                            <div className="admin-form-section-head">
                                <strong>{config.createLabel}</strong>
                                <small>Formulaire dedie — {config.label}</small>
                            </div>
                            <div className="admin-form-grid">
                                {(config.formFields || []).map((item) => {
                                    const id = `${menuKey}-${item.name}`;
                                    if (item.type === 'textarea') {
                                        return (
                                            <label key={item.name} htmlFor={id} className="span-2">{item.label}
                                                <textarea id={id} value={form[item.name] || ''} onChange={(e) => setForm({ ...form, [item.name]: e.target.value })} required={item.required} />
                                            </label>
                                        );
                                    }
                                    if (['select', 'location', 'project'].includes(item.type)) {
                                        return (
                                            <label key={item.name} htmlFor={id}>{item.label}
                                                <select id={id} value={form[item.name] || ''} onChange={(e) => setForm({ ...form, [item.name]: e.target.value })} required={item.required}>
                                                    <option value="">Selectionner</option>
                                                    {fieldOptions(item.type, item.options).map(([value, label]) => (
                                                        <option key={value} value={value}>{label}</option>
                                                    ))}
                                                </select>
                                            </label>
                                        );
                                    }
                                    return (
                                        <label key={item.name} htmlFor={id}>{item.label}
                                            <input
                                                id={id}
                                                type={item.type === 'email' ? 'email' : item.type === 'number' ? 'number' : item.type === 'date' ? 'date' : 'text'}
                                                value={form[item.name] || ''}
                                                onChange={(e) => setForm({ ...form, [item.name]: e.target.value })}
                                                required={item.required}
                                            />
                                        </label>
                                    );
                                })}
                            </div>
                        </div>
                    </section>
                    <div className="roles-savebar dirty">
                        <div>
                            <strong>Pret a enregistrer</strong>
                            <small>{config.label}</small>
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
                fields={config.formFields || []}
                locations={locations}
                projects={projects}
                canEdit={canUpdate}
                submitting={submitting}
                onClose={() => { setDetail(null); setEditing(false); }}
                onEdit={() => setEditing(true)}
                onCancelEdit={() => setEditing(false)}
                onSave={saveRecord}
            />
        </ResourceShell>
    );
}
