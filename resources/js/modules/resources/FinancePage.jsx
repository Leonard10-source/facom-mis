import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { api, apiForm, validationSummary } from '../../api/client';
import { Button } from '../../components/ui/Button';
import { useToast } from '../../components/ui/ToastProvider';
import { useAuth } from '../../hooks/useAuth';
import { can } from '../../utils/permissions';
import { resolveResourceConfig } from './resourceConfigs';
import { ResourceActionGrid, ResourceEmpty, ResourceShell } from './ResourceShell';

const SECTIONS = ['overview', 'records', 'expenses', 'cash', 'approvals', 'create', 'exports'];
const LIST_SECTIONS = ['records', 'expenses', 'cash', 'approvals', 'exports'];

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
    if (['approved', 'posted', 'active', 'in'].some((t) => text.includes(t))) return 'success';
    if (['rejected', 'void', 'critical', 'out'].some((t) => text.includes(t))) return 'danger';
    if (['submitted', 'draft', 'pending', 'warning'].some((t) => text.includes(t))) return 'warning';
    return 'soft';
}

function emptyBudgetForm() {
    return {
        project_id: '',
        title: '',
        currency: 'USD',
        planned_amount: '',
        revised_amount: '',
        location_id: '',
        status: 'active',
        workflow_status: 'draft',
    };
}

function emptyExpenseForm() {
    return {
        project_id: '',
        budget_id: '',
        expense_date: new Date().toISOString().slice(0, 10),
        description: '',
        amount: '',
        currency: 'USD',
        exchange_rate: '1',
        vendor: '',
        workflow_status: 'submitted',
        receipt: null,
    };
}

function emptyCashForm() {
    return {
        project_id: '',
        location_id: '',
        entry_date: new Date().toISOString().slice(0, 10),
        cashbox: 'Caisse principale',
        entry_type: 'out',
        category: '',
        description: '',
        amount: '',
        currency: 'USD',
        exchange_rate: '1',
        payment_method: 'cash',
        counterparty: '',
        status: 'posted',
        notes: '',
    };
}

function FinanceDrawer({
    open,
    budget,
    loading,
    canCreateLine,
    busy,
    onClose,
    onAddLine,
}) {
    const [lineForm, setLineForm] = useState({ code: '', label: '', category: '', planned_amount: '' });
    const [showLine, setShowLine] = useState(false);

    useEffect(() => {
        setShowLine(false);
        setLineForm({ code: '', label: '', category: '', planned_amount: '' });
    }, [budget?.id, open]);

    if (!open) return null;

    async function submitLine(event) {
        event.preventDefault();
        await onAddLine({
            ...lineForm,
            planned_amount: Number(lineForm.planned_amount),
            category: lineForm.category || null,
        });
        setLineForm({ code: '', label: '', category: '', planned_amount: '' });
        setShowLine(false);
    }

    return (
        <div className="drawer-backdrop" onClick={onClose} role="presentation">
            <aside className="record-drawer record-drawer-wide" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
                <div className="drawer-header">
                    <div>
                        <p className="eyebrow">Fiche budget</p>
                        <h3>{loading ? 'Chargement...' : (budget?.title || 'Budget')}</h3>
                        {budget?.code && <small className="drawer-subtitle">{budget.code}</small>}
                    </div>
                    <Button type="button" variant="ghost" size="sm" onClick={onClose}>Fermer</Button>
                </div>

                {loading && <p className="loading">Chargement...</p>}

                {!loading && budget && (
                    <div className="drawer-body">
                        <div className="drawer-grid">
                            <div><small>Projet</small><strong>{budget.project?.title || '—'}</strong></div>
                            <div><small>Devise</small><strong>{budget.currency || '—'}</strong></div>
                            <div><small>Planifie</small><strong>{money(budget.planned_amount, budget.currency)}</strong></div>
                            <div><small>Revise</small><strong>{money(budget.revised_amount, budget.currency)}</strong></div>
                            <div><small>Statut</small><strong>{budget.status || '—'}</strong></div>
                            <div><small>Workflow</small><strong>{budget.workflow_status || '—'}</strong></div>
                        </div>

                        <section className="drawer-relation">
                            <div className="drawer-relation-head">
                                <h4>Lignes budgetaires</h4>
                                <span>{budget.lines?.length || 0}</span>
                            </div>
                            {canCreateLine && (
                                <div style={{ marginBottom: 10 }}>
                                    <Button type="button" size="sm" variant={showLine ? 'ghost' : 'primary'} onClick={() => setShowLine((v) => !v)}>
                                        {showLine ? 'Fermer' : 'Ajouter une ligne'}
                                    </Button>
                                </div>
                            )}
                            {showLine && (
                                <form className="hr-inline-form" onSubmit={submitLine}>
                                    <label>Code<input value={lineForm.code} onChange={(e) => setLineForm({ ...lineForm, code: e.target.value })} required /></label>
                                    <label>Libelle<input value={lineForm.label} onChange={(e) => setLineForm({ ...lineForm, label: e.target.value })} required /></label>
                                    <label>Categorie<input value={lineForm.category} onChange={(e) => setLineForm({ ...lineForm, category: e.target.value })} /></label>
                                    <label>Montant<input type="number" min="0" step="0.01" value={lineForm.planned_amount} onChange={(e) => setLineForm({ ...lineForm, planned_amount: e.target.value })} required /></label>
                                    <div className="hr-inline-form-actions"><Button loading={busy}>Enregistrer</Button></div>
                                </form>
                            )}
                            {(budget.lines || []).length === 0 ? (
                                <p className="muted">Aucune ligne budgetaire.</p>
                            ) : (
                                <ul>
                                    {(budget.lines || []).map((line) => (
                                        <li key={line.id}>
                                            {line.code} · {line.label} · {money(line.planned_amount, budget.currency)}
                                            {line.category ? ` · ${line.category}` : ''}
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

export default function FinancePage() {
    const { section = 'overview' } = useParams();
    const config = resolveResourceConfig('finance');
    const { auth } = useAuth();
    const toast = useToast();
    const navigate = useNavigate();

    const [overview, setOverview] = useState(null);
    const [locations, setLocations] = useState([]);
    const [projects, setProjects] = useState([]);
    const [budgets, setBudgets] = useState([]);
    const [expenses, setExpenses] = useState([]);
    const [cashEntries, setCashEntries] = useState([]);
    const [loading, setLoading] = useState(true);
    const [loadingList, setLoadingList] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState('');
    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState('');
    const [createMode, setCreateMode] = useState('budget');
    const [budgetForm, setBudgetForm] = useState(emptyBudgetForm);
    const [expenseForm, setExpenseForm] = useState(emptyExpenseForm);
    const [cashForm, setCashForm] = useState(emptyCashForm);
    const [detail, setDetail] = useState(null);
    const [detailLoading, setDetailLoading] = useState(false);

    const canCreate = can(auth, 'finance', 'create');
    const canApprove = can(auth, 'finance', 'approve');
    const canUpdate = can(auth, 'finance', 'update');

    const availableSections = useMemo(() => {
        const items = ['overview', 'records', 'expenses', 'cash', 'approvals'];
        if (canCreate) items.push('create');
        if (can(auth, 'finance', 'export')) items.push('exports');
        return items;
    }, [auth, canCreate]);

    const loadOverview = useCallback(async () => {
        setLoading(true);
        setError('');
        try {
            const [summary, locationResponse, projectResponse] = await Promise.all([
                api('/v1/finance/summary'),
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

    const loadBudgets = useCallback(async () => {
        setLoadingList(true);
        try {
            const params = new URLSearchParams({ per_page: '50' });
            if (search.trim()) params.set('search', search.trim());
            if (statusFilter) params.set('status', statusFilter);
            const response = await api(`/v1/finance/budgets?${params}`);
            setBudgets(response.budgets || []);
        } catch (requestError) {
            toast.error(validationSummary(requestError));
            setBudgets([]);
        } finally {
            setLoadingList(false);
        }
    }, [search, statusFilter, toast]);

    const loadExpenses = useCallback(async (forcePending = false) => {
        setLoadingList(true);
        try {
            const params = new URLSearchParams({ per_page: '50' });
            if (search.trim()) params.set('search', search.trim());
            if (forcePending) params.set('workflow_status', 'submitted');
            else if (statusFilter) params.set('workflow_status', statusFilter);
            const response = await api(`/v1/finance/expenses?${params}`);
            setExpenses(response.expenses || []);
        } catch (requestError) {
            toast.error(validationSummary(requestError));
            setExpenses([]);
        } finally {
            setLoadingList(false);
        }
    }, [search, statusFilter, toast]);

    const loadCash = useCallback(async () => {
        setLoadingList(true);
        try {
            const params = new URLSearchParams({ per_page: '50' });
            if (search.trim()) params.set('search', search.trim());
            if (statusFilter) params.set('entry_type', statusFilter);
            const response = await api(`/v1/finance/cash-journal?${params}`);
            setCashEntries(response.cash_journal || []);
        } catch (requestError) {
            toast.error(validationSummary(requestError));
            setCashEntries([]);
        } finally {
            setLoadingList(false);
        }
    }, [search, statusFilter, toast]);

    useEffect(() => { loadOverview(); }, [loadOverview]);

    useEffect(() => {
        setSearch('');
        setStatusFilter('');
    }, [section]);

    useEffect(() => {
        if (!LIST_SECTIONS.includes(section) && section !== 'create') return undefined;
        const timer = setTimeout(() => {
            if (section === 'records' || section === 'exports' || section === 'create') loadBudgets();
            if (section === 'expenses') loadExpenses(false);
            else if (section === 'approvals') loadExpenses(true);
            else if (section === 'cash') loadCash();
        }, 250);
        return () => clearTimeout(timer);
    }, [section, search, statusFilter, loadBudgets, loadExpenses, loadCash]);

    if (!SECTIONS.includes(section) || !availableSections.includes(section)) {
        return <Navigate to="/modules/finance/overview" replace />;
    }

    const summary = overview?.summary || {};
    const statistics = overview?.statistics || {};
    const alerts = overview?.alerts || [];

    async function openBudget(item) {
        setDetailLoading(true);
        setDetail(item);
        try {
            const response = await api(`/v1/finance/budgets/${item.id}`);
            setDetail(response.budget || item);
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        } finally {
            setDetailLoading(false);
        }
    }

    async function addBudgetLine(payload) {
        if (!detail?.id) return;
        setSubmitting(true);
        try {
            await api(`/v1/finance/budgets/${detail.id}/lines`, { method: 'POST', body: payload });
            toast.success('Ligne budgetaire ajoutee.');
            await openBudget(detail);
            await loadOverview();
            if (section === 'records') await loadBudgets();
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        } finally {
            setSubmitting(false);
        }
    }

    async function submitBudget(event) {
        event.preventDefault();
        setSubmitting(true);
        try {
            const payload = {
                ...budgetForm,
                planned_amount: Number(budgetForm.planned_amount),
                revised_amount: budgetForm.revised_amount === '' ? null : Number(budgetForm.revised_amount),
                location_id: budgetForm.location_id || null,
            };
            await api('/v1/finance/budgets', { method: 'POST', body: payload });
            toast.success('Budget cree.');
            setBudgetForm(emptyBudgetForm());
            await loadOverview();
            navigate('/modules/finance/records');
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        } finally {
            setSubmitting(false);
        }
    }

    async function submitExpense(event) {
        event.preventDefault();
        setSubmitting(true);
        try {
            const body = new FormData();
            Object.entries({
                ...expenseForm,
                amount: Number(expenseForm.amount),
                exchange_rate: Number(expenseForm.exchange_rate || 1),
                budget_id: expenseForm.budget_id || null,
                vendor: expenseForm.vendor || null,
            }).forEach(([key, value]) => {
                if (key === 'receipt') {
                    if (value) body.append('receipt', value);
                    return;
                }
                if (value !== null && value !== undefined && value !== '') body.append(key, value);
            });
            await apiForm('/v1/finance/expenses', body);
            toast.success('Depense enregistree.');
            setExpenseForm(emptyExpenseForm());
            await loadOverview();
            navigate('/modules/finance/expenses');
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        } finally {
            setSubmitting(false);
        }
    }

    async function submitCash(event) {
        event.preventDefault();
        setSubmitting(true);
        try {
            const payload = {
                ...cashForm,
                amount: Number(cashForm.amount),
                exchange_rate: Number(cashForm.exchange_rate || 1),
                project_id: cashForm.project_id || null,
                location_id: cashForm.location_id || null,
                category: cashForm.category || null,
                counterparty: cashForm.counterparty || null,
                notes: cashForm.notes || null,
            };
            await api('/v1/finance/cash-journal', { method: 'POST', body: payload });
            toast.success('Mouvement de caisse enregistre.');
            setCashForm(emptyCashForm());
            await loadOverview();
            navigate('/modules/finance/cash');
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        } finally {
            setSubmitting(false);
        }
    }

    async function approveExpense(item) {
        if (!canApprove) return;
        setSubmitting(true);
        try {
            await api(`/v1/finance/expenses/${item.id}/approve`, { method: 'POST' });
            toast.success('Depense approuvee.');
            await loadOverview();
            if (section === 'approvals') await loadExpenses(true);
            else await loadExpenses(false);
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        } finally {
            setSubmitting(false);
        }
    }

    async function rejectExpense(item) {
        if (!canApprove) return;
        setSubmitting(true);
        try {
            await api(`/v1/finance/expenses/${item.id}/reject`, { method: 'POST' });
            toast.success('Depense rejetee.');
            await loadOverview();
            if (section === 'approvals') await loadExpenses(true);
            else await loadExpenses(false);
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        } finally {
            setSubmitting(false);
        }
    }

    function openExport(moduleKey, format) {
        window.open(`/api/v1/exports/${moduleKey}/${format}`, '_blank', 'noopener,noreferrer');
    }

    const budgetsForExpense = budgets.length
        ? budgets
        : (overview?.budgets || []);

    return (
        <ResourceShell
            config={config}
            auth={auth}
            section={section}
            stats={summary}
            metaRight={(
                <>
                    <span className="role-chip">{summary.execution_rate ?? 0}% exec.</span>
                    <small>{money(summary.cash_balance_usd)} caisse</small>
                </>
            )}
        >
            {error && <p className="form-error" role="alert">{error}</p>}
            {(loading || loadingList) && <p className="loading">Chargement Finance...</p>}

            {!loading && section === 'overview' && (
                <>
                    <ResourceActionGrid
                        config={config}
                        auth={auth}
                        counts={{
                            records: statistics.budgets_total || overview?.budgets?.length || 0,
                            expenses: statistics.expenses_count || 0,
                            pending: summary.pending_expenses || 0,
                            cash: statistics.cash_movements_count || 0,
                        }}
                    />

                    <section className="hr-alert-grid" aria-label="Alertes finance">
                        <article>
                            <strong>{money(summary.revised_budget)}</strong>
                            <span>Budget revise</span>
                        </article>
                        <article className={(summary.expenses_usd || 0) > 0 ? 'tone-warning' : undefined}>
                            <strong>{money(summary.expenses_usd)}</strong>
                            <span>Depenses cumulees</span>
                        </article>
                        <article className="tone-success">
                            <strong>{summary.execution_rate ?? 0}%</strong>
                            <span>Taux d'execution</span>
                        </article>
                        <article className={(summary.pending_expenses || 0) > 0 ? 'tone-warning' : undefined}>
                            <strong>{summary.pending_expenses ?? 0}</strong>
                            <span>Depenses a approuver</span>
                        </article>
                        <article>
                            <strong>{money(summary.cash_balance_usd)}</strong>
                            <span>Solde de caisse</span>
                        </article>
                        <article>
                            <strong>{money(statistics.budget_absorption_gap)}</strong>
                            <span>Ecart absorption</span>
                        </article>
                    </section>

                    {alerts.length > 0 && (
                        <section className="admin-directory-card hr-overview-list">
                            <div className="admin-form-section-head">
                                <strong>Alertes budgetaires</strong>
                                <small>Depassements et seuils 80%.</small>
                            </div>
                            <ul>
                                {alerts.slice(0, 8).map((alert) => (
                                    <li key={alert.budget_id}>
                                        <button type="button" className="linkish" onClick={() => openBudget({ id: alert.budget_id, title: alert.budget })}>
                                            {alert.budget}
                                        </button>
                                        <span>{alert.rate}% · {money(alert.spent)} / {money(alert.limit)} · {alert.level}</span>
                                    </li>
                                ))}
                            </ul>
                        </section>
                    )}

                    {Array.isArray(statistics.pending_expenses) && statistics.pending_expenses.length > 0 && (
                        <section className="admin-directory-card hr-overview-list">
                            <div className="admin-form-section-head">
                                <strong>File d'approbation</strong>
                                <small><Link to="/modules/finance/approvals">Ouvrir Approbations</Link></small>
                            </div>
                            <ul>
                                {statistics.pending_expenses.slice(0, 8).map((item) => (
                                    <li key={item.id}>
                                        <span>{item.reference || item.description}</span>
                                        <span>{money(item.amount_usd)} · {item.project?.title || '—'}</span>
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
                            <strong>{section === 'exports' ? 'Exports budgets' : 'Budgets'}</strong>
                            <small>{budgets.length} resultat(s)</small>
                        </div>
                        <div className="table-header-actions">
                            {section === 'exports' && can(auth, 'finance', 'export') && (
                                <>
                                    <button className="ghost-button button-sm" type="button" onClick={() => openExport('finance', 'pdf')}>Budgets PDF</button>
                                    <button className="primary-button button-sm" type="button" onClick={() => openExport('finance', 'excel')}>Budgets Excel</button>
                                    <button className="ghost-button button-sm" type="button" onClick={() => openExport('finance-expenses', 'excel')}>Depenses Excel</button>
                                </>
                            )}
                            {section === 'records' && canCreate && (
                                <Link className="primary-button button-sm" to="/modules/finance/create">Nouveau budget</Link>
                            )}
                        </div>
                    </div>
                    <div className="roles-toolbar" style={{ margin: 16, boxShadow: 'none' }}>
                        <div className="roles-search">
                            <label htmlFor="fin-budget-search">Rechercher</label>
                            <input id="fin-budget-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Code, titre..." />
                        </div>
                        <div className="roles-search">
                            <label htmlFor="fin-budget-status">Statut</label>
                            <select id="fin-budget-status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                                <option value="">Tous</option>
                                <option value="active">Actifs</option>
                                <option value="draft">Brouillon</option>
                            </select>
                        </div>
                    </div>
                    {budgets.length === 0 ? (
                        <ResourceEmpty title="Aucun budget" text="Creez un budget rattache a un projet." actionTo={canCreate ? '/modules/finance/create' : null} actionLabel="Nouveau budget" />
                    ) : (
                        <div className="admin-directory-list">
                            {budgets.map((item) => (
                                <article className="admin-person-row resource-record-row has-actions" key={item.id}>
                                    <div className="admin-person-identity">
                                        <b className="tone-agent">BU</b>
                                        <div>
                                            <strong>{item.title}</strong>
                                            <small>{item.code} · {item.project?.title || 'Sans projet'}</small>
                                        </div>
                                    </div>
                                    <div className="admin-person-meta">
                                        <span>{money(item.revised_amount || item.planned_amount, item.currency)}</span>
                                        <small>Montant</small>
                                    </div>
                                    <div className="admin-person-meta">
                                        <span>{item.lines_count ?? item.lines?.length ?? 0} lignes</span>
                                        <small>{item.expenses_count ?? 0} depenses</small>
                                    </div>
                                    <div className="admin-person-status">
                                        <i className={`status-pill ${statusTone(item.status)}`}>{item.status}</i>
                                    </div>
                                    <div className="table-actions registry-row-actions">
                                        <button type="button" className="ghost-button button-sm" onClick={() => openBudget(item)}>Voir</button>
                                    </div>
                                </article>
                            ))}
                        </div>
                    )}
                </section>
            )}

            {!loading && !loadingList && (section === 'expenses' || section === 'approvals') && (
                <section className="admin-directory-card">
                    <div className="admin-directory-head">
                        <div>
                            <strong>{section === 'approvals' ? 'Approbations depenses' : 'Depenses'}</strong>
                            <small>{expenses.length} resultat(s)</small>
                        </div>
                        <div className="table-header-actions">
                            {section === 'expenses' && canCreate && (
                                <Button type="button" size="sm" onClick={() => { setCreateMode('expense'); navigate('/modules/finance/create'); }}>Saisir depense</Button>
                            )}
                        </div>
                    </div>
                    {section === 'expenses' && (
                        <div className="roles-toolbar" style={{ margin: 16, boxShadow: 'none' }}>
                            <div className="roles-search">
                                <label htmlFor="fin-exp-search">Rechercher</label>
                                <input id="fin-exp-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Reference, description..." />
                            </div>
                            <div className="roles-search">
                                <label htmlFor="fin-exp-status">Workflow</label>
                                <select id="fin-exp-status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                                    <option value="">Tous</option>
                                    <option value="submitted">Soumis</option>
                                    <option value="approved">Approuves</option>
                                    <option value="rejected">Rejetes</option>
                                    <option value="draft">Brouillon</option>
                                </select>
                            </div>
                        </div>
                    )}
                    {expenses.length === 0 ? (
                        <ResourceEmpty
                            title={section === 'approvals' ? 'Aucune depense en attente' : 'Aucune depense'}
                            text={section === 'approvals' ? 'La file d\'approbation est vide.' : 'Saisissez une depense rattachee a un projet.'}
                            actionTo={canCreate ? '/modules/finance/create' : null}
                            actionLabel="Saisir"
                        />
                    ) : (
                        <div className="admin-directory-list">
                            {expenses.map((item) => (
                                <article className="admin-person-row resource-record-row has-actions" key={item.id}>
                                    <div className="admin-person-identity">
                                        <b className="tone-manager">DP</b>
                                        <div>
                                            <strong>{item.description}</strong>
                                            <small>{item.reference} · {item.project?.title || '—'}</small>
                                        </div>
                                    </div>
                                    <div className="admin-person-meta">
                                        <span>{formatDate(item.expense_date)}</span>
                                        <small>{item.vendor || '—'}</small>
                                    </div>
                                    <div className="admin-person-meta">
                                        <span>{money(item.amount, item.currency)}</span>
                                        <small>{money(item.amount_usd)} USD</small>
                                    </div>
                                    <div className="admin-person-status">
                                        <i className={`status-pill ${statusTone(item.workflow_status)}`}>{item.workflow_status}</i>
                                    </div>
                                    <div className="table-actions registry-row-actions">
                                        {canApprove && item.workflow_status === 'submitted' && (
                                            <>
                                                <button type="button" className="primary-button button-sm" disabled={submitting} onClick={() => approveExpense(item)}>Approuver</button>
                                                <button type="button" className="danger-button button-sm" disabled={submitting} onClick={() => rejectExpense(item)}>Rejeter</button>
                                            </>
                                        )}
                                    </div>
                                </article>
                            ))}
                        </div>
                    )}
                </section>
            )}

            {!loading && !loadingList && section === 'cash' && (
                <section className="admin-directory-card">
                    <div className="admin-directory-head">
                        <div>
                            <strong>Tresorerie / journal de caisse</strong>
                            <small>{cashEntries.length} mouvement(s) · solde {money(summary.cash_balance_usd)}</small>
                        </div>
                        <div className="table-header-actions">
                            {canCreate && (
                                <Button type="button" size="sm" onClick={() => { setCreateMode('cash'); navigate('/modules/finance/create'); }}>Nouveau mouvement</Button>
                            )}
                        </div>
                    </div>
                    <div className="roles-toolbar" style={{ margin: 16, boxShadow: 'none' }}>
                        <div className="roles-search">
                            <label htmlFor="fin-cash-search">Rechercher</label>
                            <input id="fin-cash-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Reference, caisse..." />
                        </div>
                        <div className="roles-search">
                            <label htmlFor="fin-cash-type">Type</label>
                            <select id="fin-cash-type" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                                <option value="">Tous</option>
                                <option value="in">Entree</option>
                                <option value="out">Sortie</option>
                                <option value="transfer">Transfert</option>
                                <option value="adjustment">Ajustement</option>
                            </select>
                        </div>
                    </div>
                    {cashEntries.length === 0 ? (
                        <ResourceEmpty title="Aucun mouvement" text="Enregistrez les entrees et sorties de caisse." actionTo={canCreate ? '/modules/finance/create' : null} actionLabel="Saisir" />
                    ) : (
                        <div className="admin-directory-list">
                            {cashEntries.map((item) => (
                                <article className="admin-person-row resource-record-row has-actions" key={item.id}>
                                    <div className="admin-person-identity">
                                        <b className="tone-agent">CA</b>
                                        <div>
                                            <strong>{item.description}</strong>
                                            <small>{item.reference} · {item.cashbox}</small>
                                        </div>
                                    </div>
                                    <div className="admin-person-meta">
                                        <span>{formatDate(item.entry_date)}</span>
                                        <small>{item.payment_method}</small>
                                    </div>
                                    <div className="admin-person-meta">
                                        <span>{money(item.amount, item.currency)}</span>
                                        <small>{money(item.amount_usd)} USD</small>
                                    </div>
                                    <div className="admin-person-status">
                                        <i className={`status-pill ${statusTone(item.entry_type)}`}>{item.entry_type}</i>
                                    </div>
                                </article>
                            ))}
                        </div>
                    )}
                </section>
            )}

            {!loading && section === 'create' && canCreate && (
                <form
                    className="admin-create-page"
                    onSubmit={createMode === 'budget' ? submitBudget : createMode === 'expense' ? submitExpense : submitCash}
                >
                    <div className="roles-domain-tabs" style={{ marginBottom: 4 }}>
                        {[
                            ['budget', 'Budget'],
                            ['expense', 'Depense'],
                            ['cash', 'Tresorerie'],
                        ].map(([key, label]) => (
                            <button key={key} type="button" className={createMode === key ? 'active' : undefined} onClick={() => setCreateMode(key)}>
                                {label}
                            </button>
                        ))}
                    </div>

                    <section className="admin-form-card">
                        <div className="admin-form-section">
                            <div className="admin-form-section-head">
                                <strong>
                                    {createMode === 'budget' ? 'Nouveau budget' : createMode === 'expense' ? 'Saisir une depense' : 'Mouvement de caisse'}
                                </strong>
                                <small>Saisie guidee Finance ONG.</small>
                            </div>
                            <div className="admin-form-grid">
                                {createMode === 'budget' && (
                                    <>
                                        <label>Projet
                                            <select value={budgetForm.project_id} onChange={(e) => setBudgetForm({ ...budgetForm, project_id: e.target.value })} required>
                                                <option value="">Selectionner</option>
                                                {projects.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
                                            </select>
                                        </label>
                                        <label>Titre
                                            <input value={budgetForm.title} onChange={(e) => setBudgetForm({ ...budgetForm, title: e.target.value })} required />
                                        </label>
                                        <label>Montant planifie
                                            <input type="number" min="0" step="0.01" value={budgetForm.planned_amount} onChange={(e) => setBudgetForm({ ...budgetForm, planned_amount: e.target.value })} required />
                                        </label>
                                        <label>Devise
                                            <select value={budgetForm.currency} onChange={(e) => setBudgetForm({ ...budgetForm, currency: e.target.value })}>
                                                <option value="USD">USD</option>
                                                <option value="CDF">CDF</option>
                                            </select>
                                        </label>
                                        <label>Localisation
                                            <select value={budgetForm.location_id} onChange={(e) => setBudgetForm({ ...budgetForm, location_id: e.target.value })}>
                                                <option value="">Auto / projet</option>
                                                {locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                                            </select>
                                        </label>
                                    </>
                                )}

                                {createMode === 'expense' && (
                                    <>
                                        <label>Projet
                                            <select value={expenseForm.project_id} onChange={(e) => setExpenseForm({ ...expenseForm, project_id: e.target.value, budget_id: '' })} required>
                                                <option value="">Selectionner</option>
                                                {projects.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
                                            </select>
                                        </label>
                                        <label>Budget
                                            <select value={expenseForm.budget_id} onChange={(e) => setExpenseForm({ ...expenseForm, budget_id: e.target.value })}>
                                                <option value="">Aucun</option>
                                                {budgetsForExpense
                                                    .filter((b) => !expenseForm.project_id || String(b.project_id) === String(expenseForm.project_id))
                                                    .map((b) => <option key={b.id} value={b.id}>{b.title}</option>)}
                                            </select>
                                        </label>
                                        <label>Date
                                            <input type="date" value={expenseForm.expense_date} onChange={(e) => setExpenseForm({ ...expenseForm, expense_date: e.target.value })} required />
                                        </label>
                                        <label>Montant
                                            <input type="number" min="0" step="0.01" value={expenseForm.amount} onChange={(e) => setExpenseForm({ ...expenseForm, amount: e.target.value })} required />
                                        </label>
                                        <label>Devise
                                            <select value={expenseForm.currency} onChange={(e) => setExpenseForm({ ...expenseForm, currency: e.target.value })}>
                                                <option value="USD">USD</option>
                                                <option value="CDF">CDF</option>
                                            </select>
                                        </label>
                                        <label>Taux de change
                                            <input type="number" min="0.000001" step="0.000001" value={expenseForm.exchange_rate} onChange={(e) => setExpenseForm({ ...expenseForm, exchange_rate: e.target.value })} />
                                        </label>
                                        <label>Fournisseur
                                            <input value={expenseForm.vendor} onChange={(e) => setExpenseForm({ ...expenseForm, vendor: e.target.value })} />
                                        </label>
                                        <label>Statut initial
                                            <select value={expenseForm.workflow_status} onChange={(e) => setExpenseForm({ ...expenseForm, workflow_status: e.target.value })}>
                                                <option value="draft">Brouillon</option>
                                                <option value="submitted">Soumettre</option>
                                            </select>
                                        </label>
                                        <label className="span-2">Description
                                            <textarea value={expenseForm.description} onChange={(e) => setExpenseForm({ ...expenseForm, description: e.target.value })} required rows={2} />
                                        </label>
                                        <label className="span-2">Justificatif
                                            <input type="file" accept=".pdf,.jpg,.jpeg,.png" onChange={(e) => setExpenseForm({ ...expenseForm, receipt: e.target.files?.[0] || null })} />
                                        </label>
                                    </>
                                )}

                                {createMode === 'cash' && (
                                    <>
                                        <label>Date
                                            <input type="date" value={cashForm.entry_date} onChange={(e) => setCashForm({ ...cashForm, entry_date: e.target.value })} required />
                                        </label>
                                        <label>Caisse
                                            <input value={cashForm.cashbox} onChange={(e) => setCashForm({ ...cashForm, cashbox: e.target.value })} required />
                                        </label>
                                        <label>Type
                                            <select value={cashForm.entry_type} onChange={(e) => setCashForm({ ...cashForm, entry_type: e.target.value })}>
                                                <option value="in">Entree</option>
                                                <option value="out">Sortie</option>
                                                <option value="transfer">Transfert</option>
                                                <option value="adjustment">Ajustement</option>
                                            </select>
                                        </label>
                                        <label>Montant
                                            <input type="number" min="0.01" step="0.01" value={cashForm.amount} onChange={(e) => setCashForm({ ...cashForm, amount: e.target.value })} required />
                                        </label>
                                        <label>Devise
                                            <select value={cashForm.currency} onChange={(e) => setCashForm({ ...cashForm, currency: e.target.value })}>
                                                <option value="USD">USD</option>
                                                <option value="CDF">CDF</option>
                                            </select>
                                        </label>
                                        <label>Mode paiement
                                            <select value={cashForm.payment_method} onChange={(e) => setCashForm({ ...cashForm, payment_method: e.target.value })}>
                                                <option value="cash">Especes</option>
                                                <option value="bank">Banque</option>
                                                <option value="mobile_money">Mobile money</option>
                                                <option value="cheque">Cheque</option>
                                                <option value="other">Autre</option>
                                            </select>
                                        </label>
                                        <label>Projet
                                            <select value={cashForm.project_id} onChange={(e) => setCashForm({ ...cashForm, project_id: e.target.value })}>
                                                <option value="">Aucun</option>
                                                {projects.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
                                            </select>
                                        </label>
                                        <label>Contrepartie
                                            <input value={cashForm.counterparty} onChange={(e) => setCashForm({ ...cashForm, counterparty: e.target.value })} />
                                        </label>
                                        <label className="span-2">Description
                                            <textarea value={cashForm.description} onChange={(e) => setCashForm({ ...cashForm, description: e.target.value })} required rows={2} />
                                        </label>
                                    </>
                                )}
                            </div>
                        </div>
                    </section>

                    <div className="roles-savebar dirty">
                        <div>
                            <strong>Pret a enregistrer</strong>
                            <small>Finance · {createMode}</small>
                        </div>
                        <div className="roles-savebar-actions">
                            <Button type="button" variant="ghost" onClick={() => navigate('/modules/finance/records')} disabled={submitting}>Annuler</Button>
                            <Button loading={submitting}>Enregistrer</Button>
                        </div>
                    </div>
                </form>
            )}

            <FinanceDrawer
                open={Boolean(detail)}
                budget={detail}
                loading={detailLoading}
                canCreateLine={canUpdate || canCreate}
                busy={submitting}
                onClose={() => setDetail(null)}
                onAddLine={addBudgetLine}
            />
        </ResourceShell>
    );
}
