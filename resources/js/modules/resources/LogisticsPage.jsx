import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { api, validationSummary } from '../../api/client';
import { Button } from '../../components/ui/Button';
import { useToast } from '../../components/ui/ToastProvider';
import { useAuth } from '../../hooks/useAuth';
import { can } from '../../utils/permissions';
import { resolveResourceConfig } from './resourceConfigs';
import { ResourceActionGrid, ResourceEmpty, ResourceShell } from './ResourceShell';

const SECTIONS = ['overview', 'records', 'items', 'movements', 'alerts', 'create', 'exports'];
const LIST_SECTIONS = ['records', 'items', 'movements', 'alerts', 'exports'];

function formatDate(value) {
    if (!value) return '—';
    return String(value).slice(0, 10);
}

function formatNumber(value) {
    if (value === null || value === undefined || value === '') return '—';
    return Number(value).toLocaleString('fr-FR', { maximumFractionDigits: 2 });
}

function money(value, currency = 'USD') {
    if (value === null || value === undefined || value === '') return '—';
    return `${formatNumber(value)} ${currency}`;
}

function statusTone(value) {
    const text = String(value || '').toLowerCase();
    if (['active', 'in'].includes(text)) return 'success';
    if (['inactive', 'out', 'stock_out'].includes(text)) return 'danger';
    if (['adjustment', 'alert'].includes(text)) return 'warning';
    return 'soft';
}

function movementLabel(type) {
    return { in: 'Entree', out: 'Sortie', adjustment: 'Ajustement' }[type] || type;
}

function emptyWarehouseForm() {
    return {
        name: '',
        code: '',
        manager_name: '',
        status: 'active',
        location_id: '',
    };
}

function emptyItemForm() {
    return {
        warehouse_id: '',
        sku: '',
        name: '',
        category: '',
        unit: 'piece',
        quantity_on_hand: '0',
        minimum_quantity: '0',
        unit_cost: '0',
        currency: 'USD',
    };
}

function emptyMovementForm() {
    return {
        stock_item_id: '',
        project_id: '',
        movement_type: 'in',
        quantity: '',
        movement_date: new Date().toISOString().slice(0, 10),
        reference: '',
        notes: '',
    };
}

function ItemDrawer({
    open,
    item,
    loading,
    warehouses,
    projects,
    canEdit,
    canCreate,
    busy,
    onClose,
    onSave,
    onAddMovement,
}) {
    const [editing, setEditing] = useState(false);
    const [form, setForm] = useState(emptyItemForm());
    const [movementOpen, setMovementOpen] = useState(false);
    const [movementForm, setMovementForm] = useState(emptyMovementForm());

    useEffect(() => {
        if (!item) return;
        setEditing(false);
        setMovementOpen(false);
        setForm({
            warehouse_id: item.warehouse_id || '',
            sku: item.sku || '',
            name: item.name || '',
            category: item.category || '',
            unit: item.unit || 'piece',
            quantity_on_hand: String(item.quantity_on_hand ?? 0),
            minimum_quantity: String(item.minimum_quantity ?? 0),
            unit_cost: String(item.unit_cost ?? 0),
            currency: item.currency || 'USD',
        });
        setMovementForm({ ...emptyMovementForm(), stock_item_id: item.id });
    }, [item?.id, open]);

    if (!open) return null;

    async function submitEdit(event) {
        event.preventDefault();
        await onSave({
            warehouse_id: form.warehouse_id,
            sku: form.sku,
            name: form.name,
            category: form.category || null,
            unit: form.unit,
            minimum_quantity: Number(form.minimum_quantity || 0),
            unit_cost: Number(form.unit_cost || 0),
            currency: form.currency,
        });
        setEditing(false);
    }

    async function submitMovement(event) {
        event.preventDefault();
        await onAddMovement({
            project_id: movementForm.project_id || null,
            movement_type: movementForm.movement_type,
            quantity: Number(movementForm.quantity),
            movement_date: movementForm.movement_date,
            reference: movementForm.reference || null,
            notes: movementForm.notes || null,
        });
        setMovementForm({ ...emptyMovementForm(), stock_item_id: item.id });
        setMovementOpen(false);
    }

    const isAlert = item && Number(item.quantity_on_hand) <= Number(item.minimum_quantity);

    return (
        <div className="drawer-backdrop" onClick={onClose} role="presentation">
            <aside className="record-drawer record-drawer-wide" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
                <div className="drawer-header">
                    <div>
                        <p className="eyebrow">{editing ? 'Edition article' : 'Fiche article'}</p>
                        <h3>{loading ? 'Chargement...' : (item?.name || 'Article')}</h3>
                        {item?.sku && <small className="drawer-subtitle">{item.sku}</small>}
                    </div>
                    <div className="drawer-header-actions">
                        {!editing && canEdit && item && !loading && (
                            <Button type="button" variant="ghost" size="sm" onClick={() => setEditing(true)}>Modifier</Button>
                        )}
                        <Button type="button" variant="ghost" size="sm" onClick={onClose}>Fermer</Button>
                    </div>
                </div>

                {loading && <p className="loading">Chargement...</p>}

                {!loading && item && editing && (
                    <form className="drawer-edit-form" onSubmit={submitEdit}>
                        <div className="drawer-edit-grid">
                            <label>Entrepot
                                <select value={form.warehouse_id} onChange={(e) => setForm({ ...form, warehouse_id: e.target.value })} required>
                                    <option value="">Selectionner</option>
                                    {warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                                </select>
                            </label>
                            <label>SKU<input value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} required /></label>
                            <label className="span-2">Nom<input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></label>
                            <label>Categorie<input value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} /></label>
                            <label>Unite<input value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} required /></label>
                            <label>Seuil min.<input type="number" min="0" step="0.01" value={form.minimum_quantity} onChange={(e) => setForm({ ...form, minimum_quantity: e.target.value })} /></label>
                            <label>Cout unitaire<input type="number" min="0" step="0.01" value={form.unit_cost} onChange={(e) => setForm({ ...form, unit_cost: e.target.value })} /></label>
                            <label>Devise
                                <select value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value })}>
                                    <option value="USD">USD</option>
                                    <option value="CDF">CDF</option>
                                </select>
                            </label>
                        </div>
                        <p className="muted" style={{ marginTop: 8 }}>Le stock disponible se met a jour uniquement via les mouvements.</p>
                        <div className="drawer-actions">
                            <Button type="button" variant="ghost" onClick={() => setEditing(false)} disabled={busy}>Annuler</Button>
                            <Button loading={busy}>Enregistrer</Button>
                        </div>
                    </form>
                )}

                {!loading && item && !editing && (
                    <div className="drawer-body">
                        <div className="drawer-grid">
                            <div><small>Entrepot</small><strong>{item.warehouse?.name || '—'}</strong></div>
                            <div><small>Stock</small><strong className={isAlert ? 'tone-warning' : undefined}>{formatNumber(item.quantity_on_hand)} {item.unit}</strong></div>
                            <div><small>Seuil</small><strong>{formatNumber(item.minimum_quantity)}</strong></div>
                            <div><small>Valeur</small><strong>{money(Number(item.quantity_on_hand) * Number(item.unit_cost), item.currency)}</strong></div>
                            <div><small>Categorie</small><strong>{item.category || '—'}</strong></div>
                            <div><small>Cout</small><strong>{money(item.unit_cost, item.currency)}</strong></div>
                        </div>

                        <section className="drawer-relation">
                            <div className="drawer-relation-head">
                                <h4>Mouvements</h4>
                                <span>{item.movements?.length || item.movements_count || 0}</span>
                            </div>
                            {canCreate && (
                                <div style={{ marginBottom: 10 }}>
                                    <Button type="button" size="sm" variant={movementOpen ? 'ghost' : 'primary'} onClick={() => setMovementOpen((v) => !v)}>
                                        {movementOpen ? 'Fermer' : 'Nouveau mouvement'}
                                    </Button>
                                </div>
                            )}
                            {movementOpen && (
                                <form className="hr-inline-form" onSubmit={submitMovement}>
                                    <label>Type
                                        <select value={movementForm.movement_type} onChange={(e) => setMovementForm({ ...movementForm, movement_type: e.target.value })}>
                                            <option value="in">Entree</option>
                                            <option value="out">Sortie</option>
                                            <option value="adjustment">Ajustement (stock = valeur)</option>
                                        </select>
                                    </label>
                                    <label>Quantite<input type="number" min="0.01" step="0.01" value={movementForm.quantity} onChange={(e) => setMovementForm({ ...movementForm, quantity: e.target.value })} required /></label>
                                    <label>Date<input type="date" value={movementForm.movement_date} onChange={(e) => setMovementForm({ ...movementForm, movement_date: e.target.value })} required /></label>
                                    <label>Projet
                                        <select value={movementForm.project_id} onChange={(e) => setMovementForm({ ...movementForm, project_id: e.target.value })}>
                                            <option value="">Aucun</option>
                                            {projects.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
                                        </select>
                                    </label>
                                    <label>Reference<input value={movementForm.reference} onChange={(e) => setMovementForm({ ...movementForm, reference: e.target.value })} /></label>
                                    <label className="span-2">Notes
                                        <textarea value={movementForm.notes} onChange={(e) => setMovementForm({ ...movementForm, notes: e.target.value })} rows={2} />
                                    </label>
                                    <div className="hr-inline-form-actions"><Button loading={busy}>Enregistrer</Button></div>
                                </form>
                            )}
                            {(item.movements || []).length === 0 ? (
                                <p className="muted">Aucun mouvement.</p>
                            ) : (
                                <ul>
                                    {(item.movements || []).slice(0, 15).map((m) => (
                                        <li key={m.id}>
                                            {movementLabel(m.movement_type)} · {formatNumber(m.quantity)} · {formatDate(m.movement_date)}
                                            {m.project?.title ? ` · ${m.project.title}` : ''}
                                            {m.reference ? ` · ${m.reference}` : ''}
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

export default function LogisticsPage() {
    const { section = 'overview' } = useParams();
    const config = resolveResourceConfig('logistics');
    const { auth } = useAuth();
    const toast = useToast();
    const navigate = useNavigate();

    const [overview, setOverview] = useState(null);
    const [locations, setLocations] = useState([]);
    const [warehouses, setWarehouses] = useState([]);
    const [items, setItems] = useState([]);
    const [movements, setMovements] = useState([]);
    const [projects, setProjects] = useState([]);
    const [loading, setLoading] = useState(true);
    const [loadingList, setLoadingList] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState('');
    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState('');
    const [warehouseFilter, setWarehouseFilter] = useState('');
    const [createMode, setCreateMode] = useState('warehouse');
    const [warehouseForm, setWarehouseForm] = useState(emptyWarehouseForm);
    const [itemForm, setItemForm] = useState(emptyItemForm);
    const [movementForm, setMovementForm] = useState(emptyMovementForm);
    const [detail, setDetail] = useState(null);
    const [detailLoading, setDetailLoading] = useState(false);

    const canCreate = can(auth, 'logistics', 'create');
    const canUpdate = can(auth, 'logistics', 'update');
    const canDelete = can(auth, 'logistics', 'delete');

    const availableSections = useMemo(() => {
        const list = ['overview', 'records', 'items', 'movements', 'alerts'];
        if (canCreate) list.push('create');
        if (can(auth, 'logistics', 'export')) list.push('exports');
        return list;
    }, [auth, canCreate]);

    const loadOverview = useCallback(async () => {
        setLoading(true);
        setError('');
        try {
            const [summary, locationResponse] = await Promise.all([
                api('/v1/logistics/summary'),
                api('/locations').catch(() => ({ locations: [] })),
            ]);
            setOverview(summary);
            setLocations(locationResponse.locations || []);
            setProjects(summary.projects || []);
            setWarehouses(summary.warehouses || []);
        } catch (requestError) {
            setError(validationSummary(requestError));
        } finally {
            setLoading(false);
        }
    }, []);

    const loadWarehouses = useCallback(async () => {
        setLoadingList(true);
        try {
            const params = new URLSearchParams({ per_page: '50' });
            if (search.trim()) params.set('search', search.trim());
            if (statusFilter) params.set('status', statusFilter);
            const response = await api(`/v1/logistics/warehouses?${params}`);
            setWarehouses(response.warehouses || []);
        } catch (requestError) {
            toast.error(validationSummary(requestError));
            setWarehouses([]);
        } finally {
            setLoadingList(false);
        }
    }, [search, statusFilter, toast]);

    const loadItems = useCallback(async (opts = {}) => {
        setLoadingList(true);
        try {
            const params = new URLSearchParams({ per_page: '50' });
            if (search.trim()) params.set('search', search.trim());
            if (warehouseFilter) params.set('warehouse_id', warehouseFilter);
            if (opts.alertsOnly || section === 'alerts') params.set('alerts_only', '1');
            const response = await api(`/v1/logistics/items?${params}`);
            setItems(response.items || []);
        } catch (requestError) {
            toast.error(validationSummary(requestError));
            setItems([]);
        } finally {
            setLoadingList(false);
        }
    }, [search, warehouseFilter, section, toast]);

    const loadMovements = useCallback(async () => {
        setLoadingList(true);
        try {
            const params = new URLSearchParams({ per_page: '50' });
            if (search.trim()) params.set('search', search.trim());
            if (statusFilter) params.set('movement_type', statusFilter);
            if (warehouseFilter) params.set('warehouse_id', warehouseFilter);
            const response = await api(`/v1/logistics/movements?${params}`);
            setMovements(response.movements || []);
        } catch (requestError) {
            toast.error(validationSummary(requestError));
            setMovements([]);
        } finally {
            setLoadingList(false);
        }
    }, [search, statusFilter, warehouseFilter, toast]);

    useEffect(() => { loadOverview(); }, [loadOverview]);
    useEffect(() => { setSearch(''); setStatusFilter(''); setWarehouseFilter(''); }, [section]);

    useEffect(() => {
        if (![...LIST_SECTIONS, 'create'].includes(section)) return undefined;
        const timer = setTimeout(() => {
            if (section === 'records' || section === 'exports') loadWarehouses();
            if (section === 'items' || section === 'alerts' || section === 'create') {
                loadItems(section === 'alerts' ? { alertsOnly: true } : {});
                if (section === 'create') loadWarehouses();
            }
            if (section === 'movements') loadMovements();
        }, 250);
        return () => clearTimeout(timer);
    }, [section, search, statusFilter, warehouseFilter, loadWarehouses, loadItems, loadMovements]);

    if (!SECTIONS.includes(section) || !availableSections.includes(section)) {
        return <Navigate to="/modules/logistics/overview" replace />;
    }

    const summary = overview?.summary || {};
    const statistics = overview?.statistics || {};

    async function openItem(item) {
        setDetailLoading(true);
        setDetail(item);
        try {
            const response = await api(`/v1/logistics/items/${item.id}`);
            setDetail(response.item || item);
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        } finally {
            setDetailLoading(false);
        }
    }

    async function saveItem(payload) {
        if (!detail?.id) return;
        setSubmitting(true);
        try {
            const response = await api(`/v1/logistics/items/${detail.id}`, { method: 'PUT', body: payload });
            setDetail(response.item || { ...detail, ...payload });
            toast.success('Article mis a jour.');
            await loadOverview();
            if (['items', 'alerts'].includes(section)) await loadItems(section === 'alerts' ? { alertsOnly: true } : {});
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        } finally {
            setSubmitting(false);
        }
    }

    async function addMovement(payload) {
        if (!detail?.id) return;
        setSubmitting(true);
        try {
            await api(`/v1/logistics/items/${detail.id}/movements`, { method: 'POST', body: payload });
            toast.success('Mouvement enregistre.');
            await openItem(detail);
            await loadOverview();
            if (section === 'movements') await loadMovements();
            if (['items', 'alerts'].includes(section)) await loadItems(section === 'alerts' ? { alertsOnly: true } : {});
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        } finally {
            setSubmitting(false);
        }
    }

    async function deleteWarehouse(item) {
        if (!canDelete) return;
        if (!window.confirm(`Supprimer l'entrepot « ${item.name} » ?`)) return;
        try {
            await api(`/v1/logistics/warehouses/${item.id}`, { method: 'DELETE' });
            toast.success('Entrepot supprime.');
            await loadOverview();
            await loadWarehouses();
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        }
    }

    async function deleteItem(item) {
        if (!canDelete) return;
        if (!window.confirm(`Supprimer l'article « ${item.name} » ?`)) return;
        try {
            await api(`/v1/logistics/items/${item.id}`, { method: 'DELETE' });
            toast.success('Article supprime.');
            if (detail?.id === item.id) setDetail(null);
            await loadOverview();
            await loadItems(section === 'alerts' ? { alertsOnly: true } : {});
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        }
    }

    async function submitWarehouse(event) {
        event.preventDefault();
        setSubmitting(true);
        try {
            await api('/v1/logistics/warehouses', {
                method: 'POST',
                body: {
                    ...warehouseForm,
                    code: warehouseForm.code || null,
                    manager_name: warehouseForm.manager_name || null,
                    location_id: warehouseForm.location_id || null,
                },
            });
            toast.success('Entrepot cree.');
            setWarehouseForm(emptyWarehouseForm());
            await loadOverview();
            navigate('/modules/logistics/records');
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        } finally {
            setSubmitting(false);
        }
    }

    async function submitItem(event) {
        event.preventDefault();
        setSubmitting(true);
        try {
            await api('/v1/logistics/items', {
                method: 'POST',
                body: {
                    ...itemForm,
                    category: itemForm.category || null,
                    quantity_on_hand: Number(itemForm.quantity_on_hand || 0),
                    minimum_quantity: Number(itemForm.minimum_quantity || 0),
                    unit_cost: Number(itemForm.unit_cost || 0),
                },
            });
            toast.success('Article cree.');
            setItemForm(emptyItemForm());
            await loadOverview();
            navigate('/modules/logistics/items');
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        } finally {
            setSubmitting(false);
        }
    }

    async function submitMovementCreate(event) {
        event.preventDefault();
        setSubmitting(true);
        try {
            await api(`/v1/logistics/items/${movementForm.stock_item_id}/movements`, {
                method: 'POST',
                body: {
                    project_id: movementForm.project_id || null,
                    movement_type: movementForm.movement_type,
                    quantity: Number(movementForm.quantity),
                    movement_date: movementForm.movement_date,
                    reference: movementForm.reference || null,
                    notes: movementForm.notes || null,
                },
            });
            toast.success('Mouvement cree.');
            setMovementForm(emptyMovementForm());
            await loadOverview();
            navigate('/modules/logistics/movements');
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        } finally {
            setSubmitting(false);
        }
    }

    function openExport(format) {
        window.open(`/api/v1/exports/logistics/${format}`, '_blank', 'noopener,noreferrer');
    }

    const createSubmit = {
        warehouse: submitWarehouse,
        item: submitItem,
        movement: submitMovementCreate,
    }[createMode];

    const warehouseOptions = warehouses.length ? warehouses : (overview?.warehouses || []);

    return (
        <ResourceShell
            config={config}
            auth={auth}
            section={section}
            stats={summary}
            metaRight={(
                <>
                    <span className="role-chip">{summary.warehouses_total ?? 0} entrepots</span>
                    <small>{summary.stock_alerts ?? 0} alertes</small>
                </>
            )}
        >
            {error && <p className="form-error" role="alert">{error}</p>}
            {(loading || loadingList) && <p className="loading">Chargement Logistique...</p>}

            {!loading && section === 'overview' && (
                <>
                    <ResourceActionGrid
                        config={config}
                        auth={auth}
                        counts={{
                            records: summary.warehouses_total || 0,
                            items: summary.items_total || 0,
                            movements: summary.movements_total || 0,
                            alerts: summary.stock_alerts || 0,
                            value: summary.stock_value_usd || 0,
                        }}
                    />
                    <section className="hr-alert-grid" aria-label="Alertes logistique">
                        <article>
                            <strong>{summary.warehouses_total ?? 0}</strong>
                            <span>Entrepots</span>
                        </article>
                        <article>
                            <strong>{summary.items_total ?? 0}</strong>
                            <span>Articles</span>
                        </article>
                        <article className="tone-success">
                            <strong>{formatNumber(summary.stock_value_usd)}</strong>
                            <span>Valeur stock USD</span>
                        </article>
                        <article className={(summary.stock_alerts || 0) > 0 ? 'tone-warning' : undefined}>
                            <strong>{summary.stock_alerts ?? 0}</strong>
                            <span>Alertes seuil</span>
                        </article>
                        <article className={(summary.stock_out_items || 0) > 0 ? 'tone-danger' : undefined}>
                            <strong>{summary.stock_out_items ?? 0}</strong>
                            <span>Ruptures</span>
                        </article>
                        <article>
                            <strong>{summary.movements_total ?? 0}</strong>
                            <span>Mouvements</span>
                        </article>
                    </section>

                    {Array.isArray(statistics.stock_alerts) && statistics.stock_alerts.length > 0 && (
                        <section className="admin-directory-card hr-overview-list">
                            <div className="admin-form-section-head">
                                <strong>Articles sous seuil</strong>
                                <small><Link to="/modules/logistics/alerts">Ouvrir Alertes</Link></small>
                            </div>
                            <ul>
                                {statistics.stock_alerts.slice(0, 8).map((item) => (
                                    <li key={item.id}>
                                        <button type="button" className="linkish" onClick={() => openItem(item)}>{item.sku} · {item.name}</button>
                                        <span>{formatNumber(item.quantity_on_hand)} / min {formatNumber(item.minimum_quantity)} · {item.warehouse?.name || '—'}</span>
                                    </li>
                                ))}
                            </ul>
                        </section>
                    )}

                    {Array.isArray(statistics.recent_movements) && statistics.recent_movements.length > 0 && (
                        <section className="admin-directory-card hr-overview-list">
                            <div className="admin-form-section-head">
                                <strong>Derniers mouvements</strong>
                                <small><Link to="/modules/logistics/movements">Voir tous</Link></small>
                            </div>
                            <ul>
                                {statistics.recent_movements.slice(0, 8).map((m) => (
                                    <li key={m.id}>
                                        <button type="button" className="linkish" onClick={() => m.item && openItem(m.item)}>
                                            {movementLabel(m.movement_type)} · {formatNumber(m.quantity)} · {m.item?.name || '—'}
                                        </button>
                                        <span>{formatDate(m.movement_date)} · {m.item?.warehouse?.name || '—'}</span>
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
                            <strong>{section === 'exports' ? 'Exports logistique' : 'Entrepots'}</strong>
                            <small>{warehouses.length} resultat(s)</small>
                        </div>
                        <div className="table-header-actions">
                            {section === 'exports' && can(auth, 'logistics', 'export') && (
                                <>
                                    <button className="ghost-button button-sm" type="button" onClick={() => openExport('pdf')}>PDF</button>
                                    <button className="primary-button button-sm" type="button" onClick={() => openExport('excel')}>Excel</button>
                                </>
                            )}
                            {section === 'records' && canCreate && (
                                <Link className="primary-button button-sm" to="/modules/logistics/create">Nouveau</Link>
                            )}
                        </div>
                    </div>
                    <div className="roles-toolbar" style={{ margin: 16, boxShadow: 'none' }}>
                        <div className="roles-search">
                            <label htmlFor="wh-search">Rechercher</label>
                            <input id="wh-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Code, nom, responsable..." />
                        </div>
                        <div className="roles-search">
                            <label htmlFor="wh-status">Statut</label>
                            <select id="wh-status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                                <option value="">Tous</option>
                                <option value="active">Actif</option>
                                <option value="inactive">Inactif</option>
                            </select>
                        </div>
                    </div>
                    {warehouses.length === 0 ? (
                        <ResourceEmpty title="Aucun entrepot" text="Creez un premier site de stockage." actionTo={canCreate ? '/modules/logistics/create' : null} actionLabel="Creer" />
                    ) : (
                        <div className="admin-directory-list">
                            {warehouses.map((item) => (
                                <article className="admin-person-row resource-record-row has-actions" key={item.id}>
                                    <div className="admin-person-identity">
                                        <b className="tone-manager">WH</b>
                                        <div>
                                            <strong>{item.name}</strong>
                                            <small>{item.code} · {item.location?.name || '—'}</small>
                                        </div>
                                    </div>
                                    <div className="admin-person-meta">
                                        <span>{item.manager_name || '—'}</span>
                                        <small>Responsable</small>
                                    </div>
                                    <div className="admin-person-meta">
                                        <span>{item.items_count ?? 0} articles</span>
                                        <small>Stock</small>
                                    </div>
                                    <div className="admin-person-status">
                                        <i className={`status-pill ${statusTone(item.status)}`}>{item.status}</i>
                                    </div>
                                    <div className="table-actions registry-row-actions">
                                        <Link className="ghost-button button-sm" to={`/modules/logistics/items`}>Articles</Link>
                                        {canDelete && section === 'records' && (
                                            <button type="button" className="danger-button button-sm" onClick={() => deleteWarehouse(item)}>Suppr.</button>
                                        )}
                                    </div>
                                </article>
                            ))}
                        </div>
                    )}
                </section>
            )}

            {!loading && !loadingList && (section === 'items' || section === 'alerts') && (
                <section className="admin-directory-card">
                    <div className="admin-directory-head">
                        <div>
                            <strong>{section === 'alerts' ? 'Alertes stock' : 'Articles'}</strong>
                            <small>{items.length} resultat(s)</small>
                        </div>
                        <div className="table-header-actions">
                            {canCreate && (
                                <Button type="button" size="sm" onClick={() => { setCreateMode('item'); navigate('/modules/logistics/create'); }}>Nouvel article</Button>
                            )}
                        </div>
                    </div>
                    <div className="roles-toolbar" style={{ margin: 16, boxShadow: 'none' }}>
                        <div className="roles-search">
                            <label htmlFor="it-search">Rechercher</label>
                            <input id="it-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="SKU, nom, categorie..." />
                        </div>
                        <div className="roles-search">
                            <label htmlFor="it-wh">Entrepot</label>
                            <select id="it-wh" value={warehouseFilter} onChange={(e) => setWarehouseFilter(e.target.value)}>
                                <option value="">Tous</option>
                                {warehouseOptions.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                            </select>
                        </div>
                    </div>
                    {items.length === 0 ? (
                        <ResourceEmpty
                            title={section === 'alerts' ? 'Aucune alerte' : 'Aucun article'}
                            text={section === 'alerts' ? 'Tous les stocks sont au-dessus du seuil.' : 'Ajoutez des articles a un entrepot.'}
                            actionTo={canCreate ? '/modules/logistics/create' : null}
                            actionLabel="Creer"
                        />
                    ) : (
                        <div className="admin-directory-list">
                            {items.map((item) => {
                                const alert = Number(item.quantity_on_hand) <= Number(item.minimum_quantity);
                                return (
                                    <article className="admin-person-row resource-record-row has-actions" key={item.id}>
                                        <div className="admin-person-identity">
                                            <b className="tone-agent">SK</b>
                                            <div>
                                                <strong>{item.sku} · {item.name}</strong>
                                                <small>{item.warehouse?.name || '—'} · {item.category || 'Sans categorie'}</small>
                                            </div>
                                        </div>
                                        <div className="admin-person-meta">
                                            <span>{formatNumber(item.quantity_on_hand)} {item.unit}</span>
                                            <small>min {formatNumber(item.minimum_quantity)}</small>
                                        </div>
                                        <div className="admin-person-meta">
                                            <span>{money(Number(item.quantity_on_hand) * Number(item.unit_cost), item.currency)}</span>
                                            <small>Valeur</small>
                                        </div>
                                        <div className="admin-person-status">
                                            <i className={`status-pill ${alert ? 'warning' : 'success'}`}>{alert ? 'Alerte' : 'OK'}</i>
                                        </div>
                                        <div className="table-actions registry-row-actions">
                                            <button type="button" className="ghost-button button-sm" onClick={() => openItem(item)}>Voir</button>
                                            {canDelete && section === 'items' && (
                                                <button type="button" className="danger-button button-sm" onClick={() => deleteItem(item)}>Suppr.</button>
                                            )}
                                        </div>
                                    </article>
                                );
                            })}
                        </div>
                    )}
                </section>
            )}

            {!loading && !loadingList && section === 'movements' && (
                <section className="admin-directory-card">
                    <div className="admin-directory-head">
                        <div>
                            <strong>Mouvements de stock</strong>
                            <small>{movements.length} resultat(s)</small>
                        </div>
                        <div className="table-header-actions">
                            {canCreate && (
                                <Button type="button" size="sm" onClick={() => { setCreateMode('movement'); navigate('/modules/logistics/create'); }}>Nouveau mouvement</Button>
                            )}
                        </div>
                    </div>
                    <div className="roles-toolbar" style={{ margin: 16, boxShadow: 'none' }}>
                        <div className="roles-search">
                            <label htmlFor="mv-search">Rechercher</label>
                            <input id="mv-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Reference, notes..." />
                        </div>
                        <div className="roles-search">
                            <label htmlFor="mv-type">Type</label>
                            <select id="mv-type" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                                <option value="">Tous</option>
                                <option value="in">Entree</option>
                                <option value="out">Sortie</option>
                                <option value="adjustment">Ajustement</option>
                            </select>
                        </div>
                        <div className="roles-search">
                            <label htmlFor="mv-wh">Entrepot</label>
                            <select id="mv-wh" value={warehouseFilter} onChange={(e) => setWarehouseFilter(e.target.value)}>
                                <option value="">Tous</option>
                                {warehouseOptions.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                            </select>
                        </div>
                    </div>
                    {movements.length === 0 ? (
                        <ResourceEmpty title="Aucun mouvement" text="Enregistrez une entree, sortie ou ajustement." actionTo={canCreate ? '/modules/logistics/create' : null} actionLabel="Creer" />
                    ) : (
                        <div className="admin-directory-list">
                            {movements.map((m) => (
                                <article className="admin-person-row resource-record-row has-actions" key={m.id}>
                                    <div className="admin-person-identity">
                                        <b className="tone-manager">MV</b>
                                        <div>
                                            <strong>{movementLabel(m.movement_type)} · {formatNumber(m.quantity)}</strong>
                                            <small>{m.item?.sku} · {m.item?.name || '—'}</small>
                                        </div>
                                    </div>
                                    <div className="admin-person-meta">
                                        <span>{m.item?.warehouse?.name || '—'}</span>
                                        <small>{formatDate(m.movement_date)}</small>
                                    </div>
                                    <div className="admin-person-meta">
                                        <span>{m.project?.title || '—'}</span>
                                        <small>{m.reference || 'Sans ref.'}</small>
                                    </div>
                                    <div className="admin-person-status">
                                        <i className={`status-pill ${statusTone(m.movement_type)}`}>{m.movement_type}</i>
                                    </div>
                                    <div className="table-actions registry-row-actions">
                                        {m.item && (
                                            <button type="button" className="ghost-button button-sm" onClick={() => openItem(m.item)}>Article</button>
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
                        <button type="button" className={createMode === 'warehouse' ? 'active' : undefined} onClick={() => setCreateMode('warehouse')}>Entrepot</button>
                        <button type="button" className={createMode === 'item' ? 'active' : undefined} onClick={() => setCreateMode('item')}>Article</button>
                        <button type="button" className={createMode === 'movement' ? 'active' : undefined} onClick={() => setCreateMode('movement')}>Mouvement</button>
                    </div>
                    <section className="admin-form-card">
                        <div className="admin-form-section">
                            <div className="admin-form-section-head">
                                <strong>
                                    {createMode === 'warehouse' && 'Nouvel entrepot'}
                                    {createMode === 'item' && 'Nouvel article'}
                                    {createMode === 'movement' && 'Nouveau mouvement'}
                                </strong>
                                <small>Gestion des stocks terrain et bureaux.</small>
                            </div>
                            <div className="admin-form-grid">
                                {createMode === 'warehouse' && (
                                    <>
                                        <label>Nom<input value={warehouseForm.name} onChange={(e) => setWarehouseForm({ ...warehouseForm, name: e.target.value })} required /></label>
                                        <label>Code<input value={warehouseForm.code} onChange={(e) => setWarehouseForm({ ...warehouseForm, code: e.target.value })} placeholder="Auto si vide" /></label>
                                        <label>Responsable<input value={warehouseForm.manager_name} onChange={(e) => setWarehouseForm({ ...warehouseForm, manager_name: e.target.value })} /></label>
                                        <label>Statut
                                            <select value={warehouseForm.status} onChange={(e) => setWarehouseForm({ ...warehouseForm, status: e.target.value })}>
                                                <option value="active">Actif</option>
                                                <option value="inactive">Inactif</option>
                                            </select>
                                        </label>
                                        <label>Localisation
                                            <select value={warehouseForm.location_id} onChange={(e) => setWarehouseForm({ ...warehouseForm, location_id: e.target.value })}>
                                                <option value="">—</option>
                                                {locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                                            </select>
                                        </label>
                                    </>
                                )}
                                {createMode === 'item' && (
                                    <>
                                        <label>Entrepot
                                            <select value={itemForm.warehouse_id} onChange={(e) => setItemForm({ ...itemForm, warehouse_id: e.target.value })} required>
                                                <option value="">Selectionner</option>
                                                {warehouseOptions.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                                            </select>
                                        </label>
                                        <label>SKU<input value={itemForm.sku} onChange={(e) => setItemForm({ ...itemForm, sku: e.target.value })} required /></label>
                                        <label className="span-2">Nom<input value={itemForm.name} onChange={(e) => setItemForm({ ...itemForm, name: e.target.value })} required /></label>
                                        <label>Categorie<input value={itemForm.category} onChange={(e) => setItemForm({ ...itemForm, category: e.target.value })} /></label>
                                        <label>Unite<input value={itemForm.unit} onChange={(e) => setItemForm({ ...itemForm, unit: e.target.value })} required /></label>
                                        <label>Stock initial<input type="number" min="0" step="0.01" value={itemForm.quantity_on_hand} onChange={(e) => setItemForm({ ...itemForm, quantity_on_hand: e.target.value })} /></label>
                                        <label>Seuil min.<input type="number" min="0" step="0.01" value={itemForm.minimum_quantity} onChange={(e) => setItemForm({ ...itemForm, minimum_quantity: e.target.value })} /></label>
                                        <label>Cout unitaire<input type="number" min="0" step="0.01" value={itemForm.unit_cost} onChange={(e) => setItemForm({ ...itemForm, unit_cost: e.target.value })} /></label>
                                        <label>Devise
                                            <select value={itemForm.currency} onChange={(e) => setItemForm({ ...itemForm, currency: e.target.value })}>
                                                <option value="USD">USD</option>
                                                <option value="CDF">CDF</option>
                                            </select>
                                        </label>
                                    </>
                                )}
                                {createMode === 'movement' && (
                                    <>
                                        <label className="span-2">Article
                                            <select value={movementForm.stock_item_id} onChange={(e) => setMovementForm({ ...movementForm, stock_item_id: e.target.value })} required>
                                                <option value="">Selectionner</option>
                                                {items.map((i) => <option key={i.id} value={i.id}>{i.sku} · {i.name} ({i.warehouse?.name || '—'})</option>)}
                                            </select>
                                        </label>
                                        <label>Type
                                            <select value={movementForm.movement_type} onChange={(e) => setMovementForm({ ...movementForm, movement_type: e.target.value })}>
                                                <option value="in">Entree</option>
                                                <option value="out">Sortie</option>
                                                <option value="adjustment">Ajustement</option>
                                            </select>
                                        </label>
                                        <label>Quantite<input type="number" min="0.01" step="0.01" value={movementForm.quantity} onChange={(e) => setMovementForm({ ...movementForm, quantity: e.target.value })} required /></label>
                                        <label>Date<input type="date" value={movementForm.movement_date} onChange={(e) => setMovementForm({ ...movementForm, movement_date: e.target.value })} required /></label>
                                        <label>Projet
                                            <select value={movementForm.project_id} onChange={(e) => setMovementForm({ ...movementForm, project_id: e.target.value })}>
                                                <option value="">Aucun</option>
                                                {projects.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
                                            </select>
                                        </label>
                                        <label>Reference<input value={movementForm.reference} onChange={(e) => setMovementForm({ ...movementForm, reference: e.target.value })} /></label>
                                        <label className="span-2">Notes
                                            <textarea value={movementForm.notes} onChange={(e) => setMovementForm({ ...movementForm, notes: e.target.value })} rows={2} />
                                        </label>
                                    </>
                                )}
                            </div>
                        </div>
                    </section>
                    <div className="roles-savebar dirty">
                        <div>
                            <strong>Pret a enregistrer</strong>
                            <small>Logistique · {createMode}</small>
                        </div>
                        <div className="roles-savebar-actions">
                            <Button type="button" variant="ghost" onClick={() => navigate('/modules/logistics/records')} disabled={submitting}>Annuler</Button>
                            <Button loading={submitting}>Enregistrer</Button>
                        </div>
                    </div>
                </form>
            )}

            <ItemDrawer
                open={Boolean(detail)}
                item={detail}
                loading={detailLoading}
                warehouses={warehouseOptions}
                projects={projects}
                canEdit={canUpdate}
                canCreate={canCreate}
                busy={submitting}
                onClose={() => setDetail(null)}
                onSave={saveItem}
                onAddMovement={addMovement}
            />
        </ResourceShell>
    );
}
