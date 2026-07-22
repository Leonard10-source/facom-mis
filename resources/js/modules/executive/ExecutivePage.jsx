import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { api, validationSummary } from '../../api/client';
import { Button } from '../../components/ui/Button';
import { MenuIcon } from '../../components/shared/MenuIcon';
import { useToast } from '../../components/ui/ToastProvider';
import { useAuth } from '../../hooks/useAuth';
import { can } from '../../utils/permissions';

const SECTIONS = ['overview', 'records', 'create', 'exports'];

function flattenMetrics(metrics = {}) {
    return Object.entries(metrics).flatMap(([section, values]) => (
        Object.entries(values || {}).map(([key, value]) => ({
            section,
            key,
            label: key.replaceAll('_', ' '),
            value,
        }))
    ));
}

function formatValue(value) {
    if (typeof value === 'number') {
        return Number.isInteger(value) ? String(value) : value.toLocaleString('fr-FR');
    }
    return value === null || value === undefined || value === '' ? '—' : String(value);
}

function formatDate(value) {
    if (!value) return '—';
    return new Date(value).toLocaleString('fr-FR');
}

export default function ExecutivePage() {
    const { section = 'overview' } = useParams();
    const { auth } = useAuth();
    const toast = useToast();
    const navigate = useNavigate();

    const [data, setData] = useState(null);
    const [locations, setLocations] = useState([]);
    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState('');
    const [form, setForm] = useState({
        period: new Date().toISOString().slice(0, 7),
        scope: 'global',
        location_id: '',
    });

    const availableSections = useMemo(() => {
        const items = ['overview', 'records'];
        if (can(auth, 'executive', 'create')) items.push('create');
        if (can(auth, 'executive', 'export')) items.push('exports');
        return items;
    }, [auth]);

    const load = useCallback(async () => {
        setLoading(true);
        setError('');
        try {
            const [summary, locationResponse] = await Promise.all([
                api('/v1/executive/summary'),
                api('/locations').catch(() => ({ locations: [] })),
            ]);
            setData(summary);
            setLocations(locationResponse.locations || []);
        } catch (requestError) {
            setError(validationSummary(requestError));
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    if (!SECTIONS.includes(section) || !availableSections.includes(section)) {
        return <Navigate to="/modules/executive/overview" replace />;
    }

    const metrics = data?.metrics || {};
    const snapshots = data?.snapshots || [];
    const exports = data?.exports || [];
    const health = data?.statistics || {};
    const flatMetrics = flattenMetrics(metrics);

    async function createSnapshot(event) {
        event.preventDefault();
        setSubmitting(true);
        try {
            await api('/v1/executive/snapshots', {
                method: 'POST',
                body: {
                    period: form.period || null,
                    scope: form.scope || 'global',
                    location_id: form.location_id || null,
                },
            });
            toast.success('Snapshot BI cree.');
            await load();
            navigate('/modules/executive/records');
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        } finally {
            setSubmitting(false);
        }
    }

    function downloadCsv() {
        window.open('/api/v1/executive/export.csv', '_blank', 'noopener,noreferrer');
        toast.success('Export CSV lance.');
        window.setTimeout(() => { load(); }, 800);
    }

    return (
        <div className="admin-workspace executive-workspace">
            <section className="roles-hero admin-hero executive-hero">
                <div>
                    <p className="eyebrow">Pilotage strategique</p>
                    <h3>BI Executive</h3>
                    <p>Tableaux de bord consolidés, snapshots de performance et exports de gouvernance.</p>
                </div>
                <div className="roles-hero-meta">
                    <span className="role-chip">Score {health.health_score ?? '—'}</span>
                    <small>{snapshots.length} snapshot(s) · {exports.length} export(s)</small>
                </div>
            </section>

            <nav className="module-submenu executive-submenu" aria-label="Navigation BI Executive">
                <Link to="/modules/executive/overview" className={section === 'overview' ? 'active' : undefined}>Vue d'ensemble</Link>
                <Link to="/modules/executive/records" className={section === 'records' ? 'active' : undefined}>Registre</Link>
                {can(auth, 'executive', 'create') && (
                    <Link to="/modules/executive/create" className={section === 'create' ? 'active' : undefined}>Creer</Link>
                )}
                {can(auth, 'executive', 'export') && (
                    <Link to="/modules/executive/exports" className={section === 'exports' ? 'active' : undefined}>Exports</Link>
                )}
            </nav>

            {error && <p className="form-error" role="alert">{error}</p>}
            {loading && <p className="loading">Chargement du BI Executive...</p>}

            {!loading && section === 'overview' && (
                <>
                    <section className="permission-insights" aria-label="Indicateurs BI">
                        <article>
                            <span>Score sante</span>
                            <strong>{health.health_score ?? '—'}</strong>
                            <small>indice de pilotage</small>
                        </article>
                        <article className="success">
                            <span>Snapshots</span>
                            <strong>{health.reporting_coverage?.snapshots_total ?? snapshots.length}</strong>
                            <small>historiques generes</small>
                        </article>
                        <article className={Array.isArray(health.priority_alerts) && health.priority_alerts.length ? 'warning' : 'success'}>
                            <span>Alertes</span>
                            <strong>{Array.isArray(health.priority_alerts) ? health.priority_alerts.length : 0}</strong>
                            <small>priorites a suivre</small>
                        </article>
                    </section>

                    {Array.isArray(health.priority_alerts) && health.priority_alerts.length > 0 && (
                        <section className="executive-alerts">
                            <strong>Priorites</strong>
                            <ul>
                                {health.priority_alerts.map((alert) => <li key={alert}>{alert}</li>)}
                            </ul>
                        </section>
                    )}

                    <section className="executive-metric-grid">
                        {Object.entries(metrics).map(([group, values]) => (
                            <article className="executive-metric-card" key={group}>
                                <header>
                                    <span className="access-domain-icon"><MenuIcon name="bar-chart" /></span>
                                    <div>
                                        <strong>{group.replaceAll('_', ' ')}</strong>
                                        <small>{Object.keys(values || {}).length} indicateur(s)</small>
                                    </div>
                                </header>
                                <div className="executive-metric-list">
                                    {Object.entries(values || {}).map(([key, value]) => (
                                        <div key={key}>
                                            <small>{key.replaceAll('_', ' ')}</small>
                                            <strong>{formatValue(value)}</strong>
                                        </div>
                                    ))}
                                </div>
                            </article>
                        ))}
                    </section>

                    <section className="module-action-grid">
                        <Link className="module-action-card" to="/modules/executive/records">
                            <span><MenuIcon name="bar-chart" /></span>
                            <strong>Registre des snapshots</strong>
                            <small>Historique des cliches BI generes.</small>
                        </Link>
                        {can(auth, 'executive', 'create') && (
                            <Link className="module-action-card" to="/modules/executive/create">
                                <span>+</span>
                                <strong>Creer un snapshot</strong>
                                <small>Figer les metriques a une periode donnee.</small>
                            </Link>
                        )}
                        {can(auth, 'executive', 'export') && (
                            <Link className="module-action-card" to="/modules/executive/exports">
                                <span>EX</span>
                                <strong>Exports BI</strong>
                                <small>Telechargement CSV et journal des exports.</small>
                            </Link>
                        )}
                    </section>
                </>
            )}

            {!loading && section === 'records' && (
                <section className="admin-directory-card">
                    <div className="admin-directory-head">
                        <div>
                            <strong>Registre des snapshots</strong>
                            <small>{snapshots.length} cliche(s) disponible(s)</small>
                        </div>
                        {can(auth, 'executive', 'create') && (
                            <Link className="primary-button button-sm" to="/modules/executive/create">Creer</Link>
                        )}
                    </div>

                    {snapshots.length === 0 ? (
                        <div className="admin-empty">
                            <strong>Aucun snapshot</strong>
                            <p>Creez un premier cliche pour figer la performance executive.</p>
                            {can(auth, 'executive', 'create') && (
                                <Link className="primary-button" to="/modules/executive/create">Creer un snapshot</Link>
                            )}
                        </div>
                    ) : (
                        <div className="admin-directory-list">
                            {snapshots.map((snapshot) => (
                                <article className="admin-person-row executive-snapshot-row" key={snapshot.id}>
                                    <div className="admin-person-identity">
                                        <b className="tone-manager">BI</b>
                                        <div>
                                            <strong>{snapshot.period || 'Periode'}</strong>
                                            <small>Scope {snapshot.scope || 'global'}</small>
                                        </div>
                                    </div>
                                    <div className="admin-person-meta">
                                        <span>{snapshot.location?.name || 'Perimetre global'}</span>
                                        <small>Localisation</small>
                                    </div>
                                    <div className="admin-person-meta">
                                        <span>{formatDate(snapshot.generated_at || snapshot.created_at)}</span>
                                        <small>Genere le</small>
                                    </div>
                                    <div className="admin-person-status">
                                        <i className="status-pill success">Snapshot</i>
                                        <small>#{snapshot.id}</small>
                                    </div>
                                </article>
                            ))}
                        </div>
                    )}
                </section>
            )}

            {!loading && section === 'create' && can(auth, 'executive', 'create') && (
                <form className="admin-create-page" onSubmit={createSnapshot}>
                    <section className="admin-form-card">
                        <div className="admin-form-section">
                            <div className="admin-form-section-head">
                                <strong>Nouveau snapshot BI</strong>
                                <small>Capture les metriques executives pour une periode et un perimetre.</small>
                            </div>
                            <div className="admin-form-grid">
                                <label htmlFor="bi-period">Periode
                                    <input
                                        id="bi-period"
                                        type="month"
                                        value={form.period}
                                        onChange={(e) => setForm({ ...form, period: e.target.value })}
                                        required
                                    />
                                </label>
                                <label htmlFor="bi-scope">Perimetre
                                    <select id="bi-scope" value={form.scope} onChange={(e) => setForm({ ...form, scope: e.target.value })}>
                                        <option value="global">Global</option>
                                        <option value="programs">Programmes</option>
                                        <option value="finance">Finance</option>
                                        <option value="operations">Operations</option>
                                    </select>
                                </label>
                                <label htmlFor="bi-location">Localisation
                                    <select id="bi-location" value={form.location_id} onChange={(e) => setForm({ ...form, location_id: e.target.value })}>
                                        <option value="">Perimetre global</option>
                                        {locations.map((location) => (
                                            <option key={location.id} value={location.id}>{location.name}</option>
                                        ))}
                                    </select>
                                </label>
                            </div>
                        </div>

                        <div className="admin-form-section">
                            <div className="admin-form-section-head">
                                <strong>Apercu metriques actuelles</strong>
                                <small>{flatMetrics.length} indicateur(s) seront figes dans le snapshot</small>
                            </div>
                            <div className="executive-preview-grid">
                                {flatMetrics.slice(0, 8).map((item) => (
                                    <div key={`${item.section}-${item.key}`}>
                                        <small>{item.section} · {item.label}</small>
                                        <strong>{formatValue(item.value)}</strong>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </section>

                    <div className="roles-savebar dirty">
                        <div>
                            <strong>Pret a generer</strong>
                            <small>{form.period} · {form.scope}</small>
                        </div>
                        <div className="roles-savebar-actions">
                            <Button type="button" variant="ghost" onClick={() => navigate('/modules/executive/records')} disabled={submitting}>Annuler</Button>
                            <Button loading={submitting}>Creer le snapshot</Button>
                        </div>
                    </div>
                </form>
            )}

            {!loading && section === 'exports' && can(auth, 'executive', 'export') && (
                <div className="executive-exports">
                    <section className="roles-toolbar">
                        <div>
                            <strong>Export executive</strong>
                            <p className="muted">Telechargez le resume CSV consolide et suivez l'historique des exports.</p>
                        </div>
                        <Button type="button" onClick={downloadCsv}>Exporter CSV</Button>
                    </section>

                    <section className="admin-directory-card">
                        <div className="admin-directory-head">
                            <div>
                                <strong>Historique des exports</strong>
                                <small>{exports.length} export(s)</small>
                            </div>
                        </div>

                        {exports.length === 0 ? (
                            <div className="admin-empty">
                                <strong>Aucun export pour le moment</strong>
                                <p>Lancez un export CSV pour constituer l'historique.</p>
                            </div>
                        ) : (
                            <div className="admin-directory-list">
                                {exports.map((item) => (
                                    <article className="admin-person-row executive-snapshot-row" key={item.id}>
                                        <div className="admin-person-identity">
                                            <b className="tone-agent">EX</b>
                                            <div>
                                                <strong>{item.report_type || 'executive-summary'}</strong>
                                                <small>{item.format || 'csv'}</small>
                                            </div>
                                        </div>
                                        <div className="admin-person-meta">
                                            <span>{item.location?.name || 'Global'}</span>
                                            <small>Localisation</small>
                                        </div>
                                        <div className="admin-person-meta">
                                            <span>{formatDate(item.generated_at || item.created_at)}</span>
                                            <small>Genere le</small>
                                        </div>
                                        <div className="admin-person-status">
                                            <i className={`status-pill ${item.status === 'ready' || item.status === 'completed' ? 'success' : 'warning'}`}>
                                                {item.status || 'queued'}
                                            </i>
                                        </div>
                                    </article>
                                ))}
                            </div>
                        )}
                    </section>
                </div>
            )}
        </div>
    );
}
