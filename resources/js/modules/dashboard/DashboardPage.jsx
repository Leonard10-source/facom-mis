import { Link } from 'react-router-dom';
import { resolveModule } from '../../api/endpoints';
import { BrandLogo } from '../../components/shared/BrandLogo';
import { MenuIcon } from '../../components/shared/MenuIcon';
import { useApi } from '../../hooks/useApi';
import { useAuth } from '../../hooks/useAuth';
import { usePermissions } from '../../hooks/usePermissions';
import { groupMenusByDomain, moduleMenuPath } from '../../navigation/facomNavigation';

function formatNumber(value) {
    if (value === null || value === undefined || value === '') return '—';
    const number = Number(value);
    if (Number.isNaN(number)) return String(value);
    return number.toLocaleString('fr-FR', { maximumFractionDigits: number % 1 === 0 ? 0 : 1 });
}

function formatCurrency(value) {
    const number = Number(value || 0);
    return `${number.toLocaleString('fr-FR', { maximumFractionDigits: 0 })} USD`;
}

function formatPercent(value) {
    const number = Number(value || 0);
    return `${number.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} %`;
}

function formatDate(value) {
    if (!value) return '—';
    return new Date(value).toLocaleDateString('fr-FR', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
    });
}

function statusLabel(status) {
    const map = {
        active: 'Actifs',
        draft: 'Brouillons',
        completed: 'Termines',
        closed: 'Clos',
        suspended: 'Suspendus',
        pending: 'En attente',
        approved: 'Approuves',
    };
    return map[String(status || '').toLowerCase()] || String(status || 'Autre');
}

function KpiTile({ label, value, hint, tone = 'blue', icon = 'dashboard', to }) {
    const content = (
        <>
            <div className="dash-kpi-top">
                <span className={`dash-kpi-icon tone-${tone}`}><MenuIcon name={icon} /></span>
                <small>{label}</small>
            </div>
            <strong>{value}</strong>
            <em>{hint}</em>
        </>
    );

    if (to) {
        return <Link className={`dash-kpi tone-${tone}`} to={to}>{content}</Link>;
    }

    return <article className={`dash-kpi tone-${tone}`}>{content}</article>;
}

function DistributionList({ title, items, emptyLabel }) {
    const total = items.reduce((sum, item) => sum + Number(item.total || 0), 0) || 1;

    return (
        <section className="dash-panel">
            <header className="dash-panel-head">
                <div>
                    <p className="eyebrow">Repartition</p>
                    <h3>{title}</h3>
                </div>
                <span>{items.length} categories</span>
            </header>
            {items.length === 0 ? (
                <p className="dash-empty">{emptyLabel}</p>
            ) : (
                <ul className="dash-bars">
                    {items.map((item) => {
                        const value = Number(item.total || 0);
                        const pct = Math.max(4, Math.round((value / total) * 100));
                        return (
                            <li key={`${item.label}-${item.total}`}>
                                <div>
                                    <strong>{item.label}</strong>
                                    <span>{formatNumber(value)}</span>
                                </div>
                                <i style={{ '--dash-bar': `${pct}%` }} />
                            </li>
                        );
                    })}
                </ul>
            )}
        </section>
    );
}

export default function DashboardPage() {
    const { auth } = useAuth();
    const { readableMenus } = usePermissions(auth);
    const { data, loading, errorMessage } = useApi('/v1/dashboard');

    const metrics = data?.metrics || data?.kpis || {};
    const kpis = data?.kpis || {};
    const domains = groupMenusByDomain(readableMenus);
    const projectStatuses = (data?.projects_by_status || []).map((row) => ({
        label: statusLabel(row.status),
        total: row.total,
    }));
    const beneficiaryCategories = (data?.beneficiaries_by_category || []).map((row) => ({
        label: row.category || 'Non categorise',
        total: row.total,
    }));
    const interventions = data?.recent_interventions || [];
    const today = new Date().toLocaleDateString('fr-FR', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
    });
    const scope = auth.user?.location?.name || 'Perimetre global';
    const progress = Number(metrics.average_project_progress ?? kpis.average_project_progress ?? 0);
    const achievement = Number(metrics.indicator_achievement_rate ?? kpis.indicator_achievement_rate ?? 0);
    const alerts = Number(metrics.critical_alerts ?? metrics.alerts_count ?? kpis.critical_alerts ?? 0);
    const late = Number(metrics.activities_late ?? kpis.activities_late ?? 0);

    return (
        <div className="dashboard-layout dashboard-home dash-home">
            <section className="dash-hero">
                <div className="dash-hero-copy">
                    <BrandLogo size="sm" showWordmark={false} />
                    <p className="dash-hero-kicker">Tableau de bord operationnel</p>
                    <h2>Bienvenue, {auth.user?.name || 'collegue'}</h2>
                    <p>
                        Vue consolidee des programmes, de l&apos;impact et de la gouvernance FACOM
                        pour un pilotage digne d&apos;une organisation internationale.
                    </p>
                </div>
                <div className="dash-hero-meta">
                    <div>
                        <small>Date</small>
                        <strong>{today}</strong>
                    </div>
                    <div>
                        <small>Perimetre</small>
                        <strong>{scope}</strong>
                    </div>
                    <div>
                        <small>Role</small>
                        <strong>{auth.user?.role || 'Utilisateur'}</strong>
                    </div>
                </div>
            </section>

            {errorMessage && <p className="form-error" role="alert">{errorMessage}</p>}
            {loading && <p className="loading">Chargement des indicateurs...</p>}

            <section className="dash-kpi-grid" aria-label="Indicateurs cles">
                <KpiTile
                    label="Beneficiaires"
                    value={formatNumber(metrics.beneficiaries_count ?? metrics.beneficiaries ?? kpis.beneficiaries)}
                    hint="Personnes suivies"
                    tone="blue"
                    icon="hand-heart"
                    to="/modules/beneficiaries/overview"
                />
                <KpiTile
                    label="Projets actifs"
                    value={formatNumber(metrics.active_projects ?? kpis.active_projects)}
                    hint="Portefeuille en cours"
                    tone="green"
                    icon="folder-kanban"
                    to="/modules/projects/overview"
                />
                <KpiTile
                    label="Avancement moyen"
                    value={formatPercent(progress)}
                    hint="Progression programmes"
                    tone="teal"
                    icon="chart"
                />
                <KpiTile
                    label="Atteinte MEAL"
                    value={formatPercent(achievement)}
                    hint="Taux d'indicateurs"
                    tone="green"
                    icon="bar-chart"
                    to="/modules/meal/overview"
                />
                <KpiTile
                    label="Depenses"
                    value={formatCurrency(metrics.expenses_usd ?? metrics.budget_total ?? kpis.expenses_usd)}
                    hint="Execution financiere"
                    tone="amber"
                    icon="wallet"
                    to="/modules/finance/overview"
                />
                <KpiTile
                    label="Alertes critiques"
                    value={formatNumber(alerts)}
                    hint={alerts > 0 ? 'Action requise' : 'Situation stable'}
                    tone="red"
                    icon="bell"
                    to="/modules/notifications/overview"
                />
            </section>

            <section className="dash-pulse" aria-label="Signaux de pilotage">
                <article className="dash-pulse-card">
                    <header>
                        <p className="eyebrow">Performance</p>
                        <h3>Avancement des projets</h3>
                    </header>
                    <strong>{formatPercent(progress)}</strong>
                    <div className="dash-meter" aria-hidden="true">
                        <i style={{ width: `${Math.min(100, Math.max(0, progress))}%` }} />
                    </div>
                    <p>{late > 0 ? `${formatNumber(late)} activite(s) en retard a traiter.` : 'Aucune activite en retard signalee.'}</p>
                </article>

                <article className="dash-pulse-card">
                    <header>
                        <p className="eyebrow">MEAL</p>
                        <h3>Atteinte des indicateurs</h3>
                    </header>
                    <strong>{formatPercent(achievement)}</strong>
                    <div className="dash-meter meal" aria-hidden="true">
                        <i style={{ width: `${Math.min(100, Math.max(0, achievement))}%` }} />
                    </div>
                    <p>Mesure consolidee des resultats par rapport aux cibles.</p>
                </article>

                <article className={`dash-pulse-card ${alerts > 0 ? 'alert' : 'stable'}`}>
                    <header>
                        <p className="eyebrow">Risque &amp; continuite</p>
                        <h3>Alertes ouvertes</h3>
                    </header>
                    <strong>{formatNumber(alerts)}</strong>
                    <p>
                        {alerts > 0
                            ? 'Des alertes critiques necessitent une attention immediate.'
                            : 'Aucune alerte critique ouverte sur votre perimetre.'}
                    </p>
                    <Link to="/modules/notifications/overview">Voir les alertes</Link>
                </article>
            </section>

            <section className="dash-insight-grid">
                <DistributionList
                    title="Projets par statut"
                    items={projectStatuses}
                    emptyLabel="Aucun projet disponible sur ce perimetre."
                />
                <DistributionList
                    title="Beneficiaires par categorie"
                    items={beneficiaryCategories}
                    emptyLabel="Aucun beneficiaire categorise pour le moment."
                />

                <section className="dash-panel dash-activity">
                    <header className="dash-panel-head">
                        <div>
                            <p className="eyebrow">Terrain</p>
                            <h3>Interventions recentes</h3>
                        </div>
                        <Link to="/modules/beneficiaries/records">Registre</Link>
                    </header>
                    {interventions.length === 0 ? (
                        <p className="dash-empty">Aucune intervention recente.</p>
                    ) : (
                        <ul className="dash-timeline">
                            {interventions.slice(0, 6).map((item) => (
                                <li key={item.id}>
                                    <b />
                                    <div>
                                        <strong>{item.intervention_type || item.description || 'Intervention'}</strong>
                                        <small>
                                            {item.beneficiary?.full_name
                                                || [item.beneficiary?.first_name, item.beneficiary?.last_name].filter(Boolean).join(' ')
                                                || item.beneficiary?.unique_code
                                                || item.beneficiary?.code
                                                || 'Beneficiaire'}
                                            {' · '}
                                            {item.beneficiary?.location?.name || 'Site non precise'}
                                        </small>
                                    </div>
                                    <span>{formatDate(item.intervention_date || item.created_at)}</span>
                                </li>
                            ))}
                        </ul>
                    )}
                </section>
            </section>

            <section className="dash-access">
                <header className="dash-panel-head">
                    <div>
                        <p className="eyebrow">Acces rapide</p>
                        <h3>Domaines FACOM</h3>
                    </div>
                    <span>{readableMenus.length} menus visibles</span>
                </header>
                <div className="dash-access-grid">
                    {domains.map((domain) => (
                        <article className={`dash-access-card accent-${domain.accent || 'blue'}`} key={domain.key}>
                            <span><MenuIcon name={domain.icon} /></span>
                            <div>
                                <strong>{domain.label}</strong>
                                <small>{domain.items.length} module(s)</small>
                            </div>
                            <div className="dash-access-links">
                                {domain.items.slice(0, 3).map((menu) => {
                                    const meta = resolveModule(menu.key);
                                    return (
                                        <Link key={menu.key} to={moduleMenuPath(menu.key)}>
                                            {menu.name || meta.label}
                                        </Link>
                                    );
                                })}
                            </div>
                        </article>
                    ))}
                </div>
            </section>
        </div>
    );
}
