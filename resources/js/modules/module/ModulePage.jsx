import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { api, validationSummary } from '../../api/client';
import { createEndpoints, moduleForms, resolveModule } from '../../api/endpoints';
import { AdvancedFilters, emptyFilters } from '../../components/shared/AdvancedFilters';
import { DataList } from '../../components/shared/DataList';
import { MenuIcon } from '../../components/shared/MenuIcon';
import { Button } from '../../components/ui/Button';
import { useToast } from '../../components/ui/ToastProvider';
import { useAuth } from '../../hooks/useAuth';
import { buildExportQuery, can, displayRecordTitle } from '../../utils/permissions';
import { HrEmployeeDrawer } from './HrEmployeeDrawer';

function extractRecords(response, meta) {
    if (!response) return [];
    if (Array.isArray(response[meta.collection])) return response[meta.collection];
    if (Array.isArray(response.records)) return response.records;
    if (Array.isArray(response.data)) return response.data;
    return [];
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

function SummaryCards({ response }) {
    const summary = response?.summary || response?.statistics || {};
    const entries = Object.entries(summary).filter(([, value]) => ['string', 'number'].includes(typeof value)).slice(0, 8);

    if (entries.length === 0) return null;

    return (
        <section className="management-stats">
            {entries.map(([key, value]) => (
                <article key={key}>
                    <small>{key.replaceAll('_', ' ')}</small>
                    <strong>{String(value)}</strong>
                </article>
            ))}
        </section>
    );
}

function sanitizePayload(form, auth, menuKey) {
    const payload = {
        ...form,
        location_id: form.location_id || auth.user?.location_id || null,
    };

    if (menuKey === 'hr') {
        payload.status = form.status || 'active';
        Object.keys(payload).forEach((key) => {
            if (payload[key] === '') {
                payload[key] = ['first_name', 'last_name', 'status'].includes(key) ? payload[key] : null;
            }
        });
    } else if (!payload.status) {
        payload.status = 'active';
    }

    if (menuKey === 'beneficiaries') {
        payload.consent_status = form.consent_status || 'pending';
        payload.category = form.category || 'individual';
        payload.workflow_status = form.workflow_status || 'draft';
    }

    return payload;
}

function fieldOptions(type, locations, projects) {
    if (type === 'location') return locations.map((location) => [location.id, location.name]);
    if (type === 'project') return projects.map((project) => [project.id, project.title]);
    if (type === 'status') return [['active', 'Actif'], ['inactive', 'Inactif'], ['terminated', 'Termine']];
    if (type === 'gender') return [['F', 'Feminin'], ['M', 'Masculin'], ['Autre', 'Autre']];
    return [];
}

function ModuleForm({ auth, menuKey, fields, locations, projects, onSubmit, submitting }) {
    const [form, setForm] = useState(menuKey === 'hr' ? { status: 'active' } : {});

    async function submit(event) {
        event.preventDefault();
        await onSubmit(sanitizePayload(form, auth, menuKey));
        setForm(menuKey === 'hr' ? { status: 'active' } : {});
    }

    return (
        <form className="card form-grid module-form-card" onSubmit={submit}>
            <div className="form-heading"><span>+</span><div><h2>{menuKey === 'hr' ? 'Nouvel employe' : 'Nouvel enregistrement'}</h2><p>Les erreurs de validation sont affichees automatiquement.</p></div></div>
            {fields.map(([name, label, type = 'text', required = false]) => {
                if (type === 'textarea') {
                    return (
                        <label key={name} htmlFor={name}>{label}
                            <textarea id={name} value={form[name] || ''} onChange={(e) => setForm({ ...form, [name]: e.target.value })} required={required} />
                        </label>
                    );
                }

                if (['location', 'project', 'status', 'gender'].includes(type)) {
                    return (
                        <label key={name} htmlFor={name}>{label}
                            <select id={name} value={form[name] || ''} onChange={(e) => setForm({ ...form, [name]: e.target.value })} required={required}>
                                <option value="">Selectionner</option>
                                {fieldOptions(type, locations, projects).map(([value, optionLabel]) => <option key={value} value={value}>{optionLabel}</option>)}
                            </select>
                        </label>
                    );
                }

                return (
                    <label key={name} htmlFor={name}>{label}
                        <input
                            id={name}
                            type={type === 'email' ? 'email' : type === 'date' ? 'date' : type === 'number' ? 'number' : 'text'}
                            value={form[name] || ''}
                            onChange={(e) => setForm({ ...form, [name]: e.target.value })}
                            required={required}
                        />
                    </label>
                );
            })}
            <Button loading={submitting}>Enregistrer</Button>
        </form>
    );
}

function RecordDetailDrawer({ open, title, record, loading, onClose }) {
    if (!open) return null;

    return (
        <div className="drawer-backdrop" onClick={onClose} role="presentation">
            <aside className="record-drawer" onClick={(event) => event.stopPropagation()} role="dialog" aria-modal="true" aria-label={title}>
                <div className="drawer-header">
                    <div>
                        <p className="eyebrow">Fiche</p>
                        <h3>{title}</h3>
                    </div>
                    <button className="ghost-button button-sm" type="button" onClick={onClose}>Fermer</button>
                </div>
                {loading && <p className="loading">Chargement de la fiche...</p>}
                {!loading && record && (
                    <div className="drawer-grid">
                        {Object.entries(record)
                            .filter(([, value]) => ['string', 'number', 'boolean'].includes(typeof value) || value === null)
                            .slice(0, 24)
                            .map(([key, value]) => (
                                <div key={key}>
                                    <small>{key.replaceAll('_', ' ')}</small>
                                    <strong>{value === null || value === '' ? '—' : String(value)}</strong>
                                </div>
                            ))}
                        {record.location?.name && (
                            <div>
                                <small>localisation</small>
                                <strong>{record.location.name}</strong>
                            </div>
                        )}
                        {record.project?.title && (
                            <div>
                                <small>projet</small>
                                <strong>{record.project.title}</strong>
                            </div>
                        )}
                    </div>
                )}
            </aside>
        </div>
    );
}

export default function ModulePage() {
    const { menuKey, section = 'overview' } = useParams();
    const { auth } = useAuth();
    const navigate = useNavigate();
    const toast = useToast();
    const meta = resolveModule(menuKey);
    const [overview, setOverview] = useState(null);
    const [records, setRecords] = useState([]);
    const [pagination, setPagination] = useState({ page: 1, last_page: 1, per_page: 25, total: 0 });
    const [page, setPage] = useState(1);
    const [locations, setLocations] = useState([]);
    const [projects, setProjects] = useState([]);
    const [filters, setFilters] = useState(emptyFilters);
    const [loadingOverview, setLoadingOverview] = useState(true);
    const [loadingRecords, setLoadingRecords] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState('');
    const [detail, setDetail] = useState(null);
    const [detailLoading, setDetailLoading] = useState(false);
    const [editing, setEditing] = useState(false);
    const searchTimer = useRef(null);

    const createPath = createEndpoints[menuKey];
    const fields = moduleForms[menuKey] || moduleForms.default;
    const listEndpoint = meta.listEndpoint || meta.endpoint;
    const supportsServerList = Boolean(meta.listEndpoint) || ['beneficiaries', 'projects', 'meal', 'hr'].includes(menuKey);
    const canUpdateRecord = Boolean(meta.canUpdate && meta.updatePath && can(auth, menuKey, 'update'));
    const showRowActions = Boolean(meta.canView || (meta.canDelete && can(auth, menuKey, 'delete')) || canUpdateRecord);

    const loadLookups = useCallback(async () => {
        const [locationResponse, projectResponse] = await Promise.all([
            api('/locations').catch(() => ({ locations: [] })),
            api('/v1/projects?per_page=100').catch(() => ({ projects: [] })),
        ]);
        setLocations(locationResponse.locations || []);
        setProjects(projectResponse.projects || []);
    }, []);

    const loadOverview = useCallback(async () => {
        setLoadingOverview(true);
        setError('');
        try {
            const response = await api(meta.endpoint);
            setOverview(response);
            if (!supportsServerList) {
                setRecords(extractRecords(response, meta));
                setPagination({ page: 1, last_page: 1, per_page: extractRecords(response, meta).length || 25, total: extractRecords(response, meta).length });
            }
        } catch (requestError) {
            setError(validationSummary(requestError));
        } finally {
            setLoadingOverview(false);
        }
    }, [meta, supportsServerList]);

    const loadRecords = useCallback(async (nextFilters = filters, nextPage = page) => {
        if (!supportsServerList) return;

        setLoadingRecords(true);
        setError('');
        try {
            const query = buildExportQuery({
                ...nextFilters,
                page: nextPage,
                per_page: 25,
            });
            const response = await api(`${listEndpoint}${query}`);
            setRecords(extractRecords(response, meta));
            setPagination(extractPagination(response));
        } catch (requestError) {
            setError(validationSummary(requestError));
            setRecords([]);
            setPagination({ page: 1, last_page: 1, per_page: 25, total: 0 });
        } finally {
            setLoadingRecords(false);
        }
    }, [filters, page, supportsServerList, listEndpoint, meta]);

    async function createRecord(payload) {
        if (!createPath) {
            toast.info('Creation non activee pour ce module dans cette interface rapide.');
            return;
        }

        setSubmitting(true);
        try {
            await api(createPath, { method: 'POST', body: payload });
            toast.success(menuKey === 'hr' ? 'Employe cree.' : 'Enregistrement cree.');
            await loadOverview();
            await loadRecords(filters, 1);
            setPage(1);
            navigate(`/modules/${menuKey}/records`);
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        } finally {
            setSubmitting(false);
        }
    }

    async function openRecord(item, startEditing = false) {
        if (!meta.canView && !startEditing) {
            toast.info('Fiche detail non disponible pour ce module.');
            return;
        }

        if (startEditing && !canUpdateRecord) {
            toast.info('Modification non autorisee.');
            return;
        }

        setEditing(startEditing);
        if (!meta.detailPath) {
            setDetail(item);
            return;
        }

        setDetailLoading(true);
        setDetail({ id: item.id, preview: item });
        try {
            const response = await api(meta.detailPath(item.id));
            const key = menuKey === 'hr' ? 'employee' : menuKey === 'beneficiaries' ? 'beneficiary' : menuKey === 'projects' ? 'project' : 'record';
            setDetail(response[key] || response.record || response.data || item);
        } catch (requestError) {
            setDetail(item);
            if (requestError?.status && requestError.status !== 404) {
                toast.error(validationSummary(requestError));
            }
        } finally {
            setDetailLoading(false);
        }
    }

    async function updateRecord(formValues) {
        if (!detail?.id || !meta.updatePath || !canUpdateRecord) {
            toast.info('Modification non autorisee.');
            return;
        }

        const payload = sanitizePayload(formValues, auth, menuKey);
        setSubmitting(true);
        try {
            const response = await api(meta.updatePath(detail.id), { method: 'PUT', body: payload });
            const key = menuKey === 'hr' ? 'employee' : 'record';
            const updated = response[key] || response.record || response.data || { ...detail, ...payload };
            setDetail(updated);
            setEditing(false);
            toast.success(menuKey === 'hr' ? 'Employe mis a jour.' : 'Enregistrement mis a jour.');
            await loadRecords(filters, page);
            await loadOverview();
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        } finally {
            setSubmitting(false);
        }
    }

    async function deleteRecord(item) {
        if (!meta.deletePath || !meta.canDelete || !can(auth, menuKey, 'delete')) {
            toast.info('Suppression non autorisee.');
            return;
        }

        const label = displayRecordTitle(item);
        if (!window.confirm(`Confirmer la suppression / archivage de « ${label} » ?`)) return;

        try {
            const response = await api(meta.deletePath(item.id), { method: 'DELETE' });
            toast.success(response.message || 'Enregistrement traite.');
            if (detail?.id === item.id) {
                setDetail(null);
                setEditing(false);
            }
            const nextPage = records.length === 1 && page > 1 ? page - 1 : page;
            setPage(nextPage);
            await loadRecords(filters, nextPage);
            await loadOverview();
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        }
    }

    function closeDetail() {
        setDetail(null);
        setEditing(false);
    }

    function onFiltersChange(nextFilters) {
        setFilters(nextFilters);
        setPage(1);

        if (searchTimer.current) clearTimeout(searchTimer.current);
        searchTimer.current = setTimeout(() => {
            loadRecords(nextFilters, 1);
        }, 350);
    }

    function resetFilters() {
        setFilters(emptyFilters);
        setPage(1);
        loadRecords(emptyFilters, 1);
    }

    useEffect(() => {
        setFilters(emptyFilters);
        setPage(1);
        setRecords([]);
        setOverview(null);
        closeDetail();
        loadLookups();
        loadOverview();
    }, [menuKey, loadLookups, loadOverview]);

    useEffect(() => {
        if (!['records', 'exports'].includes(section) || !supportsServerList) return undefined;
        loadRecords(filters, page);
        return undefined;
    }, [section, page, menuKey]); // eslint-disable-line react-hooks/exhaustive-deps

    const exportQuery = buildExportQuery(filters);
    const availableSections = ['overview', 'records'];
    if (can(auth, menuKey, 'create')) availableSections.push('create');
    if (can(auth, menuKey, 'export')) availableSections.push('exports');
    if (!availableSections.includes(section)) return <Navigate to={`/modules/${menuKey}/overview`} replace />;

    const totalLabel = supportsServerList
        ? `${pagination.total} resultat(s) · page ${pagination.page}/${pagination.last_page}`
        : `${records.length} enregistrement(s) charges`;

    return (
        <div className="module-workspace">
            <section className={`module-header-card ${meta.accent}`}>
                <div className="module-header-icon"><MenuIcon name={meta.icon} /></div>
                <div>
                    <p className="eyebrow">Module</p>
                    <h2>{meta.label}</h2>
                    <p>
                        {menuKey === 'hr'
                            ? 'Fiches employes : consultation, edition et archivage avec historique RH.'
                            : supportsServerList
                                ? 'Registre paginé côté serveur avec filtres, export et actions.'
                                : `${records.length} enregistrement(s) charges. Les actions du module sont separees par interface.`}
                    </p>
                </div>
            </section>

            <nav className="module-submenu" aria-label={`Navigation ${meta.label}`}>
                <Link to={`/modules/${menuKey}/overview`} className={section === 'overview' ? 'active' : undefined}>Vue d'ensemble</Link>
                <Link to={`/modules/${menuKey}/records`} className={section === 'records' ? 'active' : undefined}>Registre</Link>
                {can(auth, menuKey, 'create') && <Link to={`/modules/${menuKey}/create`} className={section === 'create' ? 'active' : undefined}>Creer</Link>}
                {can(auth, menuKey, 'export') && <Link to={`/modules/${menuKey}/exports`} className={section === 'exports' ? 'active' : undefined}>Exports</Link>}
            </nav>

            {error && <p className="form-error" role="alert">{error}</p>}
            {(loadingOverview || loadingRecords) && <p className="loading">Chargement du module...</p>}

            {section === 'overview' && (
                <>
                    <SummaryCards response={overview} />
                    <section className="module-action-grid">
                        <Link className="module-action-card" to={`/modules/${menuKey}/records`}>
                            <span><MenuIcon name={meta.icon} /></span>
                            <strong>Consulter le registre</strong>
                            <small>{supportsServerList ? 'Filtres, pagination serveur et actions ligne.' : `${records.length} enregistrement(s) charges.`}</small>
                        </Link>
                        {can(auth, menuKey, 'create') && (
                            <Link className="module-action-card" to={`/modules/${menuKey}/create`}>
                                <span>+</span>
                                <strong>{menuKey === 'hr' ? 'Creer un employe' : 'Creer un enregistrement'}</strong>
                                <small>Formulaire dedie pour eviter de melanger saisie et consultation.</small>
                            </Link>
                        )}
                        {can(auth, menuKey, 'export') && (
                            <Link className="module-action-card" to={`/modules/${menuKey}/exports`}>
                                <span>EX</span>
                                <strong>Exporter les donnees</strong>
                                <small>Exports PDF et Excel selon les filtres actifs.</small>
                            </Link>
                        )}
                    </section>
                </>
            )}

            {section === 'create' && can(auth, menuKey, 'create') && (
                <ModuleForm auth={auth} menuKey={menuKey} fields={fields} locations={locations} projects={projects} onSubmit={createRecord} submitting={submitting} />
            )}

            {(section === 'records' || section === 'exports') && (
                <div className="module-section-full registry-workspace">
                    {section === 'exports' && (
                        <div className="panel-header">
                            <h2>Exports {meta.label}</h2>
                            <p>Appliquez les filtres puis exportez le perimetre serveur correspondant.</p>
                        </div>
                    )}

                    <AdvancedFilters
                        filters={filters}
                        setFilters={onFiltersChange}
                        onReset={resetFilters}
                        locations={locations}
                        projects={projects}
                        records={records}
                        showSort
                    />

                    {section === 'exports' && (
                        <div className="export-toolbar">
                            <div className="export-toolbar-meta">
                                <strong>{pagination.total || records.length}</strong>
                                <span>resultat(s) exportable(s)</span>
                            </div>
                            <div className="export-toolbar-actions">
                                <button className="ghost-button" type="button" onClick={() => window.open(`/api/v1/exports/${menuKey}/pdf${exportQuery}`, '_blank', 'noopener,noreferrer')}>Exporter PDF</button>
                                <button className="primary-button" type="button" onClick={() => window.open(`/api/v1/exports/${menuKey}/excel${exportQuery}`, '_blank', 'noopener,noreferrer')}>Exporter Excel</button>
                            </div>
                        </div>
                    )}

                    <DataList
                        title={section === 'exports' ? `Apercu ${meta.label}` : `Registre ${meta.label}`}
                        menuKey={menuKey}
                        items={records}
                        totalLabel={totalLabel}
                        actionWidth={showRowActions ? (canUpdateRecord ? '220px' : '140px') : null}
                        toolbar={section === 'records' ? (
                            <div className="table-header-actions">
                                {can(auth, menuKey, 'export') && (
                                    <>
                                        <button className="ghost-button button-sm" type="button" onClick={() => window.open(`/api/v1/exports/${menuKey}/pdf${exportQuery}`, '_blank', 'noopener,noreferrer')}>PDF</button>
                                        <button className="primary-button button-sm" type="button" onClick={() => window.open(`/api/v1/exports/${menuKey}/excel${exportQuery}`, '_blank', 'noopener,noreferrer')}>Excel</button>
                                    </>
                                )}
                                {can(auth, menuKey, 'create') && (
                                    <Link className="primary-button button-sm" to={`/modules/${menuKey}/create`}>Creer</Link>
                                )}
                            </div>
                        ) : null}
                        actions={showRowActions ? ((item) => (
                            <div className="table-actions">
                                {meta.canView && (
                                    <button className="ghost-button button-sm" type="button" onClick={() => openRecord(item, false)}>Voir</button>
                                )}
                                {canUpdateRecord && (
                                    <button className="ghost-button button-sm" type="button" onClick={() => openRecord(item, true)}>Edit</button>
                                )}
                                {meta.canDelete && can(auth, menuKey, 'delete') && (
                                    <button className="danger-button button-sm" type="button" onClick={() => deleteRecord(item)}>Suppr.</button>
                                )}
                            </div>
                        )) : null}
                    />

                    {supportsServerList && pagination.last_page > 1 && (
                        <div className="pagination-bar">
                            <button className="ghost-button button-sm" type="button" disabled={page <= 1 || loadingRecords} onClick={() => setPage((current) => Math.max(1, current - 1))}>Precedent</button>
                            <span>Page {pagination.page} / {pagination.last_page}</span>
                            <button className="ghost-button button-sm" type="button" disabled={page >= pagination.last_page || loadingRecords} onClick={() => setPage((current) => current + 1)}>Suivant</button>
                        </div>
                    )}
                </div>
            )}

            {menuKey === 'hr' ? (
                <HrEmployeeDrawer
                    open={Boolean(detail)}
                    employee={detail}
                    loading={detailLoading}
                    editing={editing}
                    canEdit={canUpdateRecord}
                    fields={fields}
                    locations={locations}
                    projects={projects}
                    submitting={submitting}
                    onClose={closeDetail}
                    onEdit={() => setEditing(true)}
                    onCancelEdit={() => setEditing(false)}
                    onSave={updateRecord}
                />
            ) : (
                <RecordDetailDrawer
                    open={Boolean(detail)}
                    title={displayRecordTitle(detail?.preview || detail || {})}
                    record={detail?.preview && detailLoading ? detail.preview : detail}
                    loading={detailLoading}
                    onClose={closeDetail}
                />
            )}
        </div>
    );
}
