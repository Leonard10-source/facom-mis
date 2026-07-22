import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { api, validationSummary } from '../../api/client';
import { moduleForms } from '../../api/endpoints';
import { AdvancedFilters, emptyFilters } from '../../components/shared/AdvancedFilters';
import { DataList } from '../../components/shared/DataList';
import { Button } from '../../components/ui/Button';
import { useToast } from '../../components/ui/ToastProvider';
import { useAuth } from '../../hooks/useAuth';
import { buildExportQuery, can, displayRecordTitle } from '../../utils/permissions';
import { HrEmployeeDrawer } from '../module/HrEmployeeDrawer';
import {
    HrContractsPanel,
    HrLeavesPanel,
    HrPayrollPanel,
    HrReviewsPanel,
    HrTimesheetsPanel,
} from './HrOperationsPanel';
import { resolveResourceConfig } from './resourceConfigs';
import { ResourceActionGrid, ResourceEmpty, ResourceShell } from './ResourceShell';

const SECTIONS = ['overview', 'records', 'contracts', 'leaves', 'timesheets', 'payroll', 'reviews', 'create', 'exports'];
const OPS_SECTIONS = ['contracts', 'leaves', 'timesheets', 'payroll', 'reviews'];
const fields = moduleForms.hr;

const OPS_ENDPOINTS = {
    contracts: { path: '/v1/hr/contracts', collection: 'contracts', statusParam: 'status' },
    leaves: { path: '/v1/hr/leaves', collection: 'leaves', statusParam: 'workflow_status' },
    timesheets: { path: '/v1/hr/timesheets', collection: 'timesheets', statusParam: 'status' },
    payroll: { path: '/v1/hr/payroll', collection: 'payroll_entries', statusParam: 'status' },
    reviews: { path: '/v1/hr/performance-reviews', collection: 'performance_reviews', statusParam: 'status' },
};

function sanitizeHrPayload(form, auth) {
    const payload = {
        ...form,
        location_id: form.location_id || auth.user?.location_id || null,
        status: form.status || 'active',
    };

    Object.keys(payload).forEach((key) => {
        if (payload[key] === '') {
            payload[key] = ['first_name', 'last_name', 'status'].includes(key) ? payload[key] : null;
        }
    });

    return payload;
}

function fieldOptions(type, locations, projects) {
    if (type === 'location') return locations.map((location) => [location.id, location.name]);
    if (type === 'project') return projects.map((project) => [project.id, project.title]);
    if (type === 'status') return [['active', 'Actif'], ['inactive', 'Inactif'], ['terminated', 'Termine']];
    if (type === 'gender') return [['F', 'Feminin'], ['M', 'Masculin'], ['Autre', 'Autre']];
    return [];
}

export default function HrPage() {
    const { section = 'overview' } = useParams();
    const config = resolveResourceConfig('hr');
    const { auth } = useAuth();
    const toast = useToast();
    const navigate = useNavigate();

    const [overview, setOverview] = useState(null);
    const [records, setRecords] = useState([]);
    const [pagination, setPagination] = useState({ page: 1, last_page: 1, per_page: 25, total: 0 });
    const [page, setPage] = useState(1);
    const [locations, setLocations] = useState([]);
    const [projects, setProjects] = useState([]);
    const [filters, setFilters] = useState(emptyFilters);
    const [loading, setLoading] = useState(true);
    const [loadingRecords, setLoadingRecords] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState('');
    const [detail, setDetail] = useState(null);
    const [detailLoading, setDetailLoading] = useState(false);
    const [editing, setEditing] = useState(false);
    const [hrBusy, setHrBusy] = useState(false);
    const [form, setForm] = useState({ status: 'active' });
    const [opsItems, setOpsItems] = useState([]);
    const [opsStatus, setOpsStatus] = useState('');
    const [opsEmployees, setOpsEmployees] = useState([]);
    const [loadingOps, setLoadingOps] = useState(false);
    const searchTimer = useRef(null);

    const availableSections = useMemo(() => {
        const items = ['overview', 'records', ...OPS_SECTIONS];
        if (can(auth, 'hr', 'create')) items.push('create');
        if (can(auth, 'hr', 'export')) items.push('exports');
        return items;
    }, [auth]);

    const canUpdateRecord = can(auth, 'hr', 'update');
    const canCreateHr = can(auth, 'hr', 'create');
    const canApproveHr = can(auth, 'hr', 'approve');

    const refreshDetail = useCallback(async (employeeId) => {
        if (!employeeId) return;
        const response = await api(`/v1/hr/employees/${employeeId}`);
        setDetail(response.employee || null);
    }, []);

    const loadOverview = useCallback(async () => {
        setLoading(true);
        setError('');
        try {
            const [summary, locationResponse, projectResponse] = await Promise.all([
                api('/v1/hr/summary'),
                api('/locations').catch(() => ({ locations: [] })),
                api('/v1/projects?per_page=100').catch(() => ({ projects: [] })),
            ]);
            setOverview(summary);
            setLocations(locationResponse.locations || []);
            setProjects(projectResponse.projects || []);
        } catch (requestError) {
            setError(validationSummary(requestError));
        } finally {
            setLoading(false);
        }
    }, []);

    const loadRecords = useCallback(async (nextFilters = filters, nextPage = page) => {
        setLoadingRecords(true);
        setError('');
        try {
            const query = buildExportQuery({ ...nextFilters, page: nextPage, per_page: 25 });
            const response = await api(`/v1/hr/employees${query}`);
            setRecords(response.employees || []);
            const source = response.pagination || response.meta || {};
            setPagination({
                page: Number(source.page || source.current_page || 1),
                last_page: Number(source.last_page || 1),
                per_page: Number(source.per_page || 25),
                total: Number(source.total || 0),
            });
        } catch (requestError) {
            setError(validationSummary(requestError));
            setRecords([]);
        } finally {
            setLoadingRecords(false);
        }
    }, [filters, page]);

    useEffect(() => {
        loadOverview();
    }, [loadOverview]);

    const loadOps = useCallback(async (opsSection = section, status = opsStatus) => {
        const endpoint = OPS_ENDPOINTS[opsSection];
        if (!endpoint) return;
        setLoadingOps(true);
        setError('');
        try {
            const params = new URLSearchParams({ per_page: '50' });
            if (status) params.set(endpoint.statusParam, status);
            const [response, employeesResponse] = await Promise.all([
                api(`${endpoint.path}?${params.toString()}`),
                api('/v1/hr/employees?per_page=100&status=active').catch(() => ({ employees: [] })),
            ]);
            setOpsItems(response[endpoint.collection] || []);
            setOpsEmployees(employeesResponse.employees || []);
        } catch (requestError) {
            setError(validationSummary(requestError));
            setOpsItems([]);
        } finally {
            setLoadingOps(false);
        }
    }, [section, opsStatus]);

    useEffect(() => {
        if (!['records', 'exports'].includes(section)) return undefined;
        loadRecords(filters, page);
        return undefined;
    }, [section, page]); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        if (!OPS_SECTIONS.includes(section)) return undefined;
        setOpsStatus('');
        return undefined;
    }, [section]);

    useEffect(() => {
        if (!OPS_SECTIONS.includes(section)) return undefined;
        loadOps(section, opsStatus);
        return undefined;
    }, [section, opsStatus, loadOps]);

    if (!SECTIONS.includes(section) || !availableSections.includes(section)) {
        return <Navigate to="/modules/hr/overview" replace />;
    }

    const summary = overview?.summary || {};
    const exportQuery = buildExportQuery(filters);

    async function createEmployee(event) {
        event.preventDefault();
        setSubmitting(true);
        try {
            await api('/v1/hr/employees', { method: 'POST', body: sanitizeHrPayload(form, auth) });
            toast.success('Employe cree.');
            setForm({ status: 'active' });
            await loadOverview();
            navigate('/modules/hr/records');
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        } finally {
            setSubmitting(false);
        }
    }

    async function openRecord(item, startEditing = false) {
        if (startEditing && !canUpdateRecord) {
            toast.info('Modification non autorisee.');
            return;
        }

        setEditing(startEditing);
        setDetailLoading(true);
        setDetail({ id: item.id, preview: item });
        try {
            const response = await api(`/v1/hr/employees/${item.id}`);
            setDetail(response.employee || item);
        } catch (requestError) {
            setDetail(item);
            toast.error(validationSummary(requestError));
        } finally {
            setDetailLoading(false);
        }
    }

    async function updateRecord(formValues) {
        if (!detail?.id || !canUpdateRecord) return;
        setSubmitting(true);
        try {
            const response = await api(`/v1/hr/employees/${detail.id}`, {
                method: 'PUT',
                body: sanitizeHrPayload(formValues, auth),
            });
            setDetail(response.employee || { ...detail, ...formValues });
            setEditing(false);
            toast.success('Employe mis a jour.');
            await loadRecords(filters, page);
            await loadOverview();
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        } finally {
            setSubmitting(false);
        }
    }

    async function deleteRecord(item) {
        if (!can(auth, 'hr', 'delete')) return;
        if (!window.confirm(`Confirmer la suppression / archivage de « ${displayRecordTitle(item)} » ?`)) return;

        try {
            const response = await api(`/v1/hr/employees/${item.id}`, { method: 'DELETE' });
            toast.success(response.message || 'Employe traite.');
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

    function onFiltersChange(nextFilters) {
        setFilters(nextFilters);
        setPage(1);
        if (searchTimer.current) clearTimeout(searchTimer.current);
        searchTimer.current = setTimeout(() => loadRecords(nextFilters, 1), 350);
    }

    async function runHrAction(action, successMessage, { requireDetail = true } = {}) {
        if (requireDetail && !detail?.id) return;
        setHrBusy(true);
        try {
            await action();
            if (detail?.id) await refreshDetail(detail.id);
            await loadOverview();
            if (['records', 'exports'].includes(section)) {
                await loadRecords(filters, page);
            }
            if (OPS_SECTIONS.includes(section)) {
                await loadOps(section, opsStatus);
            }
            toast.success(successMessage);
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        } finally {
            setHrBusy(false);
        }
    }

    const createContract = (payload) => runHrAction(
        () => api('/v1/hr/contracts', { method: 'POST', body: payload }),
        'Contrat enregistre.',
        { requireDetail: Boolean(detail?.id) },
    );
    const updateContractStatus = (item, status) => runHrAction(
        () => api(`/v1/hr/contracts/${item.id}`, { method: 'PUT', body: { status } }),
        status === 'active' ? 'Contrat active.' : 'Contrat mis a jour.',
        { requireDetail: Boolean(detail?.id) },
    );
    const createLeave = (payload) => runHrAction(
        () => api('/v1/hr/leaves', { method: 'POST', body: payload }),
        'Demande de conge enregistree.',
        { requireDetail: Boolean(detail?.id) },
    );
    const updateLeaveStatus = (item, workflow_status) => runHrAction(
        () => api(`/v1/hr/leaves/${item.id}`, { method: 'PUT', body: { workflow_status } }),
        workflow_status === 'approved' ? 'Conge approuve.' : 'Conge mis a jour.',
        { requireDetail: Boolean(detail?.id) },
    );
    const createTimesheet = (payload) => runHrAction(
        () => api('/v1/hr/timesheets', { method: 'POST', body: payload }),
        'Feuille de temps enregistree.',
        { requireDetail: Boolean(detail?.id) },
    );
    const updateTimesheetStatus = (item, status) => runHrAction(
        () => api(`/v1/hr/timesheets/${item.id}`, { method: 'PUT', body: { status } }),
        status === 'approved' ? 'Temps approuve.' : 'Temps mis a jour.',
        { requireDetail: Boolean(detail?.id) },
    );
    const createPayroll = (payload) => runHrAction(
        () => api('/v1/hr/payroll', { method: 'POST', body: payload }),
        'Paie enregistree.',
        { requireDetail: Boolean(detail?.id) },
    );
    const createReview = (payload) => runHrAction(
        () => api('/v1/hr/performance-reviews', { method: 'POST', body: payload }),
        'Evaluation enregistree.',
        { requireDetail: Boolean(detail?.id) },
    );
    const updateReviewStatus = (item, status) => runHrAction(
        () => api(`/v1/hr/performance-reviews/${item.id}`, { method: 'PUT', body: { status } }),
        'Evaluation validee.',
        { requireDetail: Boolean(detail?.id) },
    );

    const stats = overview?.statistics || {};

    return (
        <ResourceShell
            config={config}
            auth={auth}
            section={section}
            stats={summary}
            metaRight={(
                <>
                    <span className="role-chip">{summary.employees_active ?? 0} actifs</span>
                    <small>{summary.employees_total ?? 0} employe(s)</small>
                </>
            )}
        >
            {error && <p className="form-error" role="alert">{error}</p>}
            {(loading || loadingRecords || loadingOps) && <p className="loading">Chargement RH...</p>}

            {!loading && section === 'overview' && (
                <>
                    <ResourceActionGrid
                        config={config}
                        auth={auth}
                        counts={{
                            records: summary.employees_total || 0,
                            contracts: summary.contracts_active || 0,
                            leaves: summary.pending_leaves || 0,
                            timesheets: summary.pending_timesheets || 0,
                            reviews: summary.performance_reviews_due_soon || 0,
                        }}
                    />

                    <section className="hr-alert-grid" aria-label="Alertes RH">
                        <article className={(summary.contracts_expiring_soon || 0) > 0 ? 'tone-warning' : undefined}>
                            <strong>{summary.contracts_expiring_soon ?? 0}</strong>
                            <span>Contrats expirant sous 60 jours</span>
                        </article>
                        <article className={(summary.employees_without_contract || 0) > 0 ? 'tone-warning' : undefined}>
                            <strong>{summary.employees_without_contract ?? 0}</strong>
                            <span>Actifs sans contrat</span>
                        </article>
                        <article className={(summary.pending_leaves || 0) > 0 ? 'tone-warning' : undefined}>
                            <strong>{summary.pending_leaves ?? 0}</strong>
                            <span>Conges a valider</span>
                        </article>
                        <article className={(summary.pending_timesheets || 0) > 0 ? 'tone-warning' : undefined}>
                            <strong>{summary.pending_timesheets ?? 0}</strong>
                            <span>Feuilles de temps a valider</span>
                        </article>
                        <article>
                            <strong>{summary.payroll_net_current_period ?? 0}</strong>
                            <span>Paie nette periode {new Date().toISOString().slice(0, 7)}</span>
                        </article>
                        <article className={(summary.performance_reviews_due_soon || 0) > 0 ? 'tone-warning' : undefined}>
                            <strong>{summary.performance_reviews_due_soon ?? 0}</strong>
                            <span>Evaluations a echeance (30 j)</span>
                        </article>
                    </section>

                    {Array.isArray(stats.by_department) && stats.by_department.length > 0 && (
                        <section className="resource-side-strip">
                            <strong>Repartition par departement</strong>
                            <div className="resource-chip-row">
                                {stats.by_department.slice(0, 10).map((row) => (
                                    <span key={row.department || 'n/a'}>{row.department || 'N/A'} · {row.total}</span>
                                ))}
                            </div>
                        </section>
                    )}

                    {Array.isArray(stats.by_location) && stats.by_location.length > 0 && (
                        <section className="resource-side-strip">
                            <strong>Repartition par localisation</strong>
                            <div className="resource-chip-row">
                                {stats.by_location.slice(0, 10).map((row) => (
                                    <span key={row.location || 'n/a'}>{row.location || 'N/A'} · {row.total}</span>
                                ))}
                            </div>
                        </section>
                    )}

                    {Array.isArray(stats.contract_expiring_soon) && stats.contract_expiring_soon.length > 0 && (
                        <section className="admin-directory-card hr-overview-list">
                            <div className="admin-form-section-head">
                                <strong>Contrats a echeance</strong>
                                <small>
                                    Prioriser le renouvellement ou la cloture.
                                    {' '}
                                    <Link to="/modules/hr/contracts">Ouvrir Contrats</Link>
                                </small>
                            </div>
                            <ul>
                                {stats.contract_expiring_soon.slice(0, 8).map((item) => (
                                    <li key={item.id}>
                                        <button type="button" className="linkish" onClick={() => openRecord(item.employee || { id: item.employee_id }, false)}>
                                            {(item.employee?.first_name || item.employee?.last_name)
                                                ? `${item.employee.first_name || ''} ${item.employee.last_name || ''}`.trim()
                                                : `Employe #${item.employee_id}`}
                                        </button>
                                        <span>{item.contract_type || 'Contrat'} · fin {String(item.end_date || '').slice(0, 10)}</span>
                                    </li>
                                ))}
                            </ul>
                        </section>
                    )}
                </>
            )}

            {!loading && !loadingOps && section === 'contracts' && (
                <HrContractsPanel
                    items={opsItems}
                    employees={opsEmployees}
                    canCreate={canCreateHr}
                    canUpdate={canUpdateRecord}
                    busy={hrBusy}
                    statusFilter={opsStatus}
                    onStatusChange={setOpsStatus}
                    onCreate={createContract}
                    onUpdateStatus={updateContractStatus}
                    onOpenEmployee={(employee) => openRecord(employee, false)}
                />
            )}

            {!loading && !loadingOps && section === 'leaves' && (
                <HrLeavesPanel
                    items={opsItems}
                    employees={opsEmployees}
                    canCreate={canCreateHr}
                    canApprove={canApproveHr}
                    busy={hrBusy}
                    statusFilter={opsStatus}
                    onStatusChange={setOpsStatus}
                    onCreate={createLeave}
                    onUpdateStatus={updateLeaveStatus}
                    onOpenEmployee={(employee) => openRecord(employee, false)}
                />
            )}

            {!loading && !loadingOps && section === 'timesheets' && (
                <HrTimesheetsPanel
                    items={opsItems}
                    employees={opsEmployees}
                    projects={projects}
                    canCreate={canCreateHr}
                    canApprove={canApproveHr}
                    busy={hrBusy}
                    statusFilter={opsStatus}
                    onStatusChange={setOpsStatus}
                    onCreate={createTimesheet}
                    onUpdateStatus={updateTimesheetStatus}
                    onOpenEmployee={(employee) => openRecord(employee, false)}
                />
            )}

            {!loading && !loadingOps && section === 'payroll' && (
                <HrPayrollPanel
                    items={opsItems}
                    employees={opsEmployees}
                    canApprove={canApproveHr}
                    busy={hrBusy}
                    statusFilter={opsStatus}
                    onStatusChange={setOpsStatus}
                    onCreate={createPayroll}
                    onOpenEmployee={(employee) => openRecord(employee, false)}
                />
            )}

            {!loading && !loadingOps && section === 'reviews' && (
                <HrReviewsPanel
                    items={opsItems}
                    employees={opsEmployees}
                    canCreate={canCreateHr}
                    canApprove={canApproveHr}
                    busy={hrBusy}
                    statusFilter={opsStatus}
                    onStatusChange={setOpsStatus}
                    onCreate={createReview}
                    onUpdateStatus={updateReviewStatus}
                    onOpenEmployee={(employee) => openRecord(employee, false)}
                />
            )}

            {!loading && section === 'create' && can(auth, 'hr', 'create') && (
                <form className="admin-create-page" onSubmit={createEmployee}>
                    <section className="admin-form-card">
                        <div className="admin-form-section">
                            <div className="admin-form-section-head">
                                <strong>Nouvel employe</strong>
                                <small>Identite, contact, affectation et statut RH.</small>
                            </div>
                            <div className="admin-form-grid">
                                {fields.map(([name, label, type = 'text', required = false]) => {
                                    if (type === 'textarea') {
                                        return (
                                            <label key={name} htmlFor={`hr-${name}`} className="span-2">{label}
                                                <textarea id={`hr-${name}`} value={form[name] || ''} onChange={(e) => setForm({ ...form, [name]: e.target.value })} required={required} />
                                            </label>
                                        );
                                    }
                                    if (['location', 'project', 'status', 'gender'].includes(type)) {
                                        return (
                                            <label key={name} htmlFor={`hr-${name}`}>{label}
                                                <select id={`hr-${name}`} value={form[name] || ''} onChange={(e) => setForm({ ...form, [name]: e.target.value })} required={required}>
                                                    <option value="">Selectionner</option>
                                                    {fieldOptions(type, locations, projects).map(([value, optionLabel]) => (
                                                        <option key={value} value={value}>{optionLabel}</option>
                                                    ))}
                                                </select>
                                            </label>
                                        );
                                    }
                                    return (
                                        <label key={name} htmlFor={`hr-${name}`}>{label}
                                            <input
                                                id={`hr-${name}`}
                                                type={type === 'email' ? 'email' : type === 'date' ? 'date' : 'text'}
                                                value={form[name] || ''}
                                                onChange={(e) => setForm({ ...form, [name]: e.target.value })}
                                                required={required}
                                            />
                                        </label>
                                    );
                                })}
                            </div>
                        </div>
                    </section>
                    <div className="roles-savebar dirty">
                        <div>
                            <strong>Pret a provisionner</strong>
                            <small>{[form.first_name, form.last_name].filter(Boolean).join(' ') || 'Nouvel employe'}</small>
                        </div>
                        <div className="roles-savebar-actions">
                            <Button type="button" variant="ghost" onClick={() => navigate('/modules/hr/records')} disabled={submitting}>Annuler</Button>
                            <Button loading={submitting}>Creer l'employe</Button>
                        </div>
                    </div>
                </form>
            )}

            {!loading && (section === 'records' || section === 'exports') && (
                <div className="registry-workspace">
                    {section === 'exports' && (
                        <div className="roles-toolbar" style={{ marginBottom: 14 }}>
                            <div>
                                <strong>Exports RH</strong>
                                <p className="muted">Filtrez puis exportez le registre employes.</p>
                            </div>
                            <div className="export-toolbar-actions">
                                <button className="ghost-button" type="button" onClick={() => window.open(`/api/v1/exports/hr/pdf${exportQuery}`, '_blank', 'noopener,noreferrer')}>PDF</button>
                                <button className="primary-button" type="button" onClick={() => window.open(`/api/v1/exports/hr/excel${exportQuery}`, '_blank', 'noopener,noreferrer')}>Excel</button>
                            </div>
                        </div>
                    )}

                    <AdvancedFilters
                        filters={filters}
                        setFilters={onFiltersChange}
                        onReset={() => { setFilters(emptyFilters); setPage(1); loadRecords(emptyFilters, 1); }}
                        locations={locations}
                        projects={projects}
                        records={records}
                        showSort
                    />

                    {records.length === 0 && !loadingRecords ? (
                        <section className="admin-directory-card">
                            <ResourceEmpty
                                title="Aucun employe"
                                text="Creez un premier profil RH pour alimenter le registre."
                                actionTo={can(auth, 'hr', 'create') ? '/modules/hr/create' : null}
                                actionLabel="Nouvel employe"
                            />
                        </section>
                    ) : (
                        <DataList
                            title={section === 'exports' ? 'Apercu RH' : 'Registre RH'}
                            menuKey="hr"
                            items={records}
                            totalLabel={`${pagination.total} resultat(s) · page ${pagination.page}/${pagination.last_page}`}
                            actionWidth="220px"
                            toolbar={section === 'records' ? (
                                <div className="table-header-actions">
                                    {can(auth, 'hr', 'export') && (
                                        <>
                                            <button className="ghost-button button-sm" type="button" onClick={() => window.open(`/api/v1/exports/hr/pdf${exportQuery}`, '_blank', 'noopener,noreferrer')}>PDF</button>
                                            <button className="primary-button button-sm" type="button" onClick={() => window.open(`/api/v1/exports/hr/excel${exportQuery}`, '_blank', 'noopener,noreferrer')}>Excel</button>
                                        </>
                                    )}
                                    {can(auth, 'hr', 'create') && <Link className="primary-button button-sm" to="/modules/hr/create">Creer</Link>}
                                </div>
                            ) : null}
                            actions={(item) => (
                                <div className="table-actions">
                                    <button className="ghost-button button-sm" type="button" onClick={() => openRecord(item, false)}>Voir</button>
                                    {canUpdateRecord && (
                                        <button className="ghost-button button-sm" type="button" onClick={() => openRecord(item, true)}>Edit</button>
                                    )}
                                    {can(auth, 'hr', 'delete') && (
                                        <button className="danger-button button-sm" type="button" onClick={() => deleteRecord(item)}>Suppr.</button>
                                    )}
                                </div>
                            )}
                        />
                    )}

                    {pagination.last_page > 1 && (
                        <div className="pagination-bar">
                            <button className="ghost-button button-sm" type="button" disabled={page <= 1 || loadingRecords} onClick={() => setPage((current) => Math.max(1, current - 1))}>Precedent</button>
                            <span>Page {pagination.page} / {pagination.last_page}</span>
                            <button className="ghost-button button-sm" type="button" disabled={page >= pagination.last_page || loadingRecords} onClick={() => setPage((current) => current + 1)}>Suivant</button>
                        </div>
                    )}
                </div>
            )}

            <HrEmployeeDrawer
                open={Boolean(detail)}
                employee={detail}
                loading={detailLoading}
                editing={editing}
                canEdit={canUpdateRecord}
                canCreate={canCreateHr}
                canApprove={canApproveHr}
                fields={fields}
                locations={locations}
                projects={projects}
                submitting={submitting}
                hrBusy={hrBusy}
                onClose={() => { setDetail(null); setEditing(false); }}
                onEdit={() => setEditing(true)}
                onCancelEdit={() => setEditing(false)}
                onSave={updateRecord}
                onCreateContract={createContract}
                onUpdateContractStatus={updateContractStatus}
                onCreateLeave={createLeave}
                onUpdateLeaveStatus={updateLeaveStatus}
                onCreateTimesheet={createTimesheet}
                onUpdateTimesheetStatus={updateTimesheetStatus}
                onCreatePayroll={createPayroll}
                onCreateReview={createReview}
                onUpdateReviewStatus={updateReviewStatus}
            />
        </ResourceShell>
    );
}
