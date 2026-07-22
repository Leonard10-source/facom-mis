import { Link } from 'react-router-dom';
import { MenuIcon } from '../../components/shared/MenuIcon';
import { can } from '../../utils/permissions';

function resolveSubmenus(config, auth) {
    const base = `/modules/${config.key}`;
    if (Array.isArray(config.submenus) && config.submenus.length > 0) {
        return config.submenus
            .filter((item) => !item.permission || can(auth, config.key, item.permission))
            .map((item) => ({
                key: item.key,
                label: item.label,
                to: `${base}/${item.key}`,
            }));
    }

    const items = [
        { key: 'overview', label: "Vue d'ensemble", to: `${base}/overview` },
        { key: 'records', label: 'Registre', to: `${base}/records` },
    ];
    if (can(auth, config.key, 'create')) {
        items.push({ key: 'create', label: 'Creer', to: `${base}/create` });
    }
    if (can(auth, config.key, 'export')) {
        items.push({ key: 'exports', label: 'Exports', to: `${base}/exports` });
    }
    return items;
}

export function ResourceShell({
    config,
    auth,
    section,
    stats = {},
    children,
    metaRight = null,
}) {
    const submenus = resolveSubmenus(config, auth);

    return (
        <div className={`admin-workspace resource-workspace resource-${config.key}`}>
            <section className={`roles-hero admin-hero ${config.heroClass}`}>
                <div>
                    <p className="eyebrow">{config.eyebrow}</p>
                    <h3>{config.label}</h3>
                    <p>{config.blurb}</p>
                </div>
                <div className="roles-hero-meta">
                    {metaRight || (
                        <>
                            <span className="role-chip">{config.shortLabel}</span>
                            <small>Ressources internes</small>
                        </>
                    )}
                </div>
            </section>

            <nav className="module-submenu" aria-label={`Navigation ${config.label}`}>
                {submenus.map((item) => (
                    <Link key={item.key} to={item.to} className={section === item.key ? 'active' : undefined}>
                        {item.label}
                    </Link>
                ))}
            </nav>

            {config.kpis?.length > 0 && section === 'overview' && (
                <section className="permission-insights" aria-label={`Indicateurs ${config.label}`}>
                    {config.kpis.map((kpi) => (
                        <article key={kpi.key} className={kpi.tone || undefined}>
                            <span>{kpi.label}</span>
                            <strong>{stats[kpi.key] ?? '—'}</strong>
                            <small>{kpi.hint}</small>
                        </article>
                    ))}
                </section>
            )}

            {children}
        </div>
    );
}

export function ResourceActionGrid({ config, auth, counts = {} }) {
    const base = `/modules/${config.key}`;

    if (config.key === 'hr') {
        return (
            <section className="module-action-grid">
                <Link className="module-action-card" to={`${base}/records`}>
                    <span><MenuIcon name={config.icon} /></span>
                    <strong>Employes</strong>
                    <small>{counts.records ?? 0} profil(s) RH.</small>
                </Link>
                <Link className="module-action-card" to={`${base}/contracts`}>
                    <span>CT</span>
                    <strong>Contrats</strong>
                    <small>{counts.contracts ?? 0} contrat(s) actif(s).</small>
                </Link>
                <Link className="module-action-card" to={`${base}/leaves`}>
                    <span>CG</span>
                    <strong>Conges</strong>
                    <small>{counts.leaves ?? 0} demande(s) en attente.</small>
                </Link>
                <Link className="module-action-card" to={`${base}/timesheets`}>
                    <span>TM</span>
                    <strong>Temps</strong>
                    <small>{counts.timesheets ?? 0} feuille(s) a valider.</small>
                </Link>
                <Link className="module-action-card" to={`${base}/payroll`}>
                    <span>PA</span>
                    <strong>Paie</strong>
                    <small>Suivi des periodes de remuneration.</small>
                </Link>
                <Link className="module-action-card" to={`${base}/reviews`}>
                    <span>EV</span>
                    <strong>Evaluations</strong>
                    <small>{counts.reviews ?? 0} revue(s) a echeance.</small>
                </Link>
                {can(auth, config.key, 'create') && (
                    <Link className="module-action-card" to={`${base}/create`}>
                        <span>+</span>
                        <strong>{config.createLabel}</strong>
                        <small>Provisionner un nouveau collaborateur.</small>
                    </Link>
                )}
                {can(auth, config.key, 'export') && (
                    <Link className="module-action-card" to={`${base}/exports`}>
                        <span>EX</span>
                        <strong>Exporter</strong>
                        <small>PDF / Excel du registre employes.</small>
                    </Link>
                )}
            </section>
        );
    }

    if (config.key === 'documents') {
        return (
            <section className="module-action-grid">
                <Link className="module-action-card" to={`${base}/records`}>
                    <span><MenuIcon name={config.icon} /></span>
                    <strong>Documents</strong>
                    <small>{counts.records ?? 0} piece(s) classees.</small>
                </Link>
                <Link className="module-action-card" to={`${base}/folders`}>
                    <span>DO</span>
                    <strong>Dossiers</strong>
                    <small>{counts.folders ?? 0} dossier(s) de classement.</small>
                </Link>
                <Link className="module-action-card" to={`${base}/validation`}>
                    <span>VA</span>
                    <strong>Validation</strong>
                    <small>{counts.pending ?? 0} document(s) en attente.</small>
                </Link>
                <Link className="module-action-card" to={`${base}/expiring`}>
                    <span>EC</span>
                    <strong>Echeances</strong>
                    <small>{counts.expiring ?? 0} expiration(s) sous 30 j.</small>
                </Link>
                {can(auth, config.key, 'create') && (
                    <Link className="module-action-card" to={`${base}/create`}>
                        <span>+</span>
                        <strong>Deposer</strong>
                        <small>Ajouter une piece a la GED.</small>
                    </Link>
                )}
                {can(auth, config.key, 'export') && (
                    <Link className="module-action-card" to={`${base}/exports`}>
                        <span>EX</span>
                        <strong>Exporter</strong>
                        <small>PDF / Excel du registre documents.</small>
                    </Link>
                )}
            </section>
        );
    }

    if (config.key === 'finance') {
        return (
            <section className="module-action-grid">
                <Link className="module-action-card" to={`${base}/records`}>
                    <span><MenuIcon name={config.icon} /></span>
                    <strong>Budgets</strong>
                    <small>{counts.records ?? 0} budget(s) projets.</small>
                </Link>
                <Link className="module-action-card" to={`${base}/expenses`}>
                    <span>DP</span>
                    <strong>Depenses</strong>
                    <small>{counts.expenses ?? 0} depense(s) enregistree(s).</small>
                </Link>
                <Link className="module-action-card" to={`${base}/cash`}>
                    <span>CA</span>
                    <strong>Tresorerie</strong>
                    <small>{counts.cash ?? 0} mouvement(s) de caisse.</small>
                </Link>
                <Link className="module-action-card" to={`${base}/approvals`}>
                    <span>AP</span>
                    <strong>Approbations</strong>
                    <small>{counts.pending ?? 0} depense(s) a valider.</small>
                </Link>
                {can(auth, config.key, 'create') && (
                    <Link className="module-action-card" to={`${base}/create`}>
                        <span>+</span>
                        <strong>Creer</strong>
                        <small>Budget, depense ou mouvement de caisse.</small>
                    </Link>
                )}
                {can(auth, config.key, 'export') && (
                    <Link className="module-action-card" to={`${base}/exports`}>
                        <span>EX</span>
                        <strong>Exporter</strong>
                        <small>Budgets et depenses PDF / Excel.</small>
                    </Link>
                )}
            </section>
        );
    }

    if (config.key === 'projects') {
        return (
            <section className="module-action-grid">
                <Link className="module-action-card" to={`${base}/records`}>
                    <span><MenuIcon name={config.icon} /></span>
                    <strong>Portefeuille</strong>
                    <small>{counts.records ?? 0} projet(s).</small>
                </Link>
                <Link className="module-action-card" to={`${base}/activities`}>
                    <span>AC</span>
                    <strong>Activites</strong>
                    <small>{counts.activities ?? 0} activite(s) · {counts.late ?? 0} en retard.</small>
                </Link>
                <Link className="module-action-card" to={`${base}/stakeholders`}>
                    <span>PA</span>
                    <strong>Partenaires</strong>
                    <small>Bailleurs et partenaires rattaches.</small>
                </Link>
                {can(auth, config.key, 'create') && (
                    <Link className="module-action-card" to={`${base}/create`}>
                        <span>+</span>
                        <strong>Creer</strong>
                        <small>Nouveau projet ou activite.</small>
                    </Link>
                )}
                {can(auth, config.key, 'export') && (
                    <Link className="module-action-card" to={`${base}/exports`}>
                        <span>EX</span>
                        <strong>Exporter</strong>
                        <small>Portefeuille PDF / Excel.</small>
                    </Link>
                )}
            </section>
        );
    }

    if (config.key === 'beneficiaries') {
        return (
            <section className="module-action-grid">
                <Link className="module-action-card" to={`${base}/records`}>
                    <span><MenuIcon name={config.icon} /></span>
                    <strong>Registre</strong>
                    <small>{counts.records ?? 0} beneficiaire(s).</small>
                </Link>
                <Link className="module-action-card" to={`${base}/households`}>
                    <span>HH</span>
                    <strong>Menages</strong>
                    <small>{counts.households ?? 0} menage(s).</small>
                </Link>
                <Link className="module-action-card" to={`${base}/consent`}>
                    <span>CO</span>
                    <strong>Consentement</strong>
                    <small>{counts.pendingConsent ?? 0} en attente.</small>
                </Link>
                <Link className="module-action-card" to={`${base}/documents`}>
                    <span>DC</span>
                    <strong>Documents</strong>
                    <small>{counts.pendingDocs ?? 0} a valider.</small>
                </Link>
                <Link className="module-action-card" to={`${base}/vulnerabilities`}>
                    <span>VU</span>
                    <strong>Vulnerabilites</strong>
                    <small>{counts.vulnerable ?? 0} profil(s) marques.</small>
                </Link>
                {can(auth, config.key, 'create') && (
                    <Link className="module-action-card" to={`${base}/create`}>
                        <span>+</span>
                        <strong>Creer</strong>
                        <small>Beneficiaire ou menage.</small>
                    </Link>
                )}
                {can(auth, config.key, 'export') && (
                    <Link className="module-action-card" to={`${base}/exports`}>
                        <span>EX</span>
                        <strong>Exporter</strong>
                        <small>Registre PDF / Excel.</small>
                    </Link>
                )}
            </section>
        );
    }

    if (config.key === 'meal') {
        return (
            <section className="module-action-grid">
                <Link className="module-action-card" to={`${base}/records`}>
                    <span><MenuIcon name={config.icon} /></span>
                    <strong>Indicateurs</strong>
                    <small>{counts.records ?? 0} indicateur(s).</small>
                </Link>
                <Link className="module-action-card" to={`${base}/achievements`}>
                    <span>RE</span>
                    <strong>Realisations</strong>
                    <small>{counts.achievements ?? 0} saisie(s) · {counts.rate ?? 0}% atteinte.</small>
                </Link>
                <Link className="module-action-card" to={`${base}/targets`}>
                    <span>CI</span>
                    <strong>Cibles</strong>
                    <small>{counts.targets ?? 0} cible(s) periodique(s).</small>
                </Link>
                {can(auth, config.key, 'create') && (
                    <Link className="module-action-card" to={`${base}/create`}>
                        <span>+</span>
                        <strong>Creer</strong>
                        <small>Indicateur, realisation ou cible.</small>
                    </Link>
                )}
                {can(auth, config.key, 'export') && (
                    <Link className="module-action-card" to={`${base}/exports`}>
                        <span>EX</span>
                        <strong>Exporter</strong>
                        <small>Indicateurs PDF / Excel.</small>
                    </Link>
                )}
            </section>
        );
    }

    if (config.key === 'logistics') {
        return (
            <section className="module-action-grid">
                <Link className="module-action-card" to={`${base}/records`}>
                    <span><MenuIcon name={config.icon} /></span>
                    <strong>Entrepots</strong>
                    <small>{counts.records ?? 0} site(s).</small>
                </Link>
                <Link className="module-action-card" to={`${base}/items`}>
                    <span>SK</span>
                    <strong>Articles</strong>
                    <small>{counts.items ?? 0} reference(s) · {counts.value ?? 0} USD.</small>
                </Link>
                <Link className="module-action-card" to={`${base}/movements`}>
                    <span>MV</span>
                    <strong>Mouvements</strong>
                    <small>{counts.movements ?? 0} entree(s)/sortie(s).</small>
                </Link>
                <Link className="module-action-card" to={`${base}/alerts`}>
                    <span>AL</span>
                    <strong>Alertes</strong>
                    <small>{counts.alerts ?? 0} stock(s) sous seuil.</small>
                </Link>
                {can(auth, config.key, 'create') && (
                    <Link className="module-action-card" to={`${base}/create`}>
                        <span>+</span>
                        <strong>Creer</strong>
                        <small>Entrepot, article ou mouvement.</small>
                    </Link>
                )}
                {can(auth, config.key, 'export') && (
                    <Link className="module-action-card" to={`${base}/exports`}>
                        <span>EX</span>
                        <strong>Exporter</strong>
                        <small>Entrepots PDF / Excel.</small>
                    </Link>
                )}
            </section>
        );
    }

    if (config.key === 'partnerships') {
        return (
            <section className="module-action-grid">
                <Link className="module-action-card" to={`${base}/records`}>
                    <span><MenuIcon name={config.icon} /></span>
                    <strong>Acteurs</strong>
                    <small>{counts.records ?? 0} partenaire(s) / institution(s).</small>
                </Link>
                <Link className="module-action-card" to={`${base}/contacts`}>
                    <span>CT</span>
                    <strong>Contacts</strong>
                    <small>{counts.contacts ?? 0} contact(s) protocolaires.</small>
                </Link>
                <Link className="module-action-card" to={`${base}/agreements`}>
                    <span>AG</span>
                    <strong>Accords</strong>
                    <small>{counts.active ?? 0} actif(s) · {counts.agreements ?? 0} total.</small>
                </Link>
                <Link className="module-action-card" to={`${base}/renewals`}>
                    <span>EC</span>
                    <strong>Echeances</strong>
                    <small>{counts.renewals ?? 0} a renouveler (90j).</small>
                </Link>
                <Link className="module-action-card" to={`${base}/donors`}>
                    <span>DN</span>
                    <strong>Bailleurs</strong>
                    <small>{counts.donors ?? 0} bailleur(s).</small>
                </Link>
                {can(auth, config.key, 'create') && (
                    <Link className="module-action-card" to={`${base}/create`}>
                        <span>+</span>
                        <strong>Creer</strong>
                        <small>Acteur, contact, accord ou bailleur.</small>
                    </Link>
                )}
                {can(auth, config.key, 'export') && (
                    <Link className="module-action-card" to={`${base}/exports`}>
                        <span>EX</span>
                        <strong>Exporter</strong>
                        <small>Acteurs PDF / Excel.</small>
                    </Link>
                )}
            </section>
        );
    }

    if (config.key === 'communication') {
        return (
            <section className="module-action-grid">
                <Link className="module-action-card" to={`${base}/records`}>
                    <span><MenuIcon name={config.icon} /></span>
                    <strong>Messages</strong>
                    <small>{counts.records ?? 0} message(s) · {counts.urgent ?? 0} urgent(s).</small>
                </Link>
                <Link className="module-action-card" to={`${base}/announcements`}>
                    <span>AN</span>
                    <strong>Annonces</strong>
                    <small>{counts.announcements ?? 0} publiee(s).</small>
                </Link>
                <Link className="module-action-card" to={`${base}/groups`}>
                    <span>GR</span>
                    <strong>Groupes</strong>
                    <small>{counts.groups ?? 0} liste(s) de diffusion.</small>
                </Link>
                <Link className="module-action-card" to={`${base}/acknowledgements`}>
                    <span>ACK</span>
                    <strong>Accuses</strong>
                    <small>{counts.unread ?? 0} en attente · {counts.rate ?? 0}%.</small>
                </Link>
                {can(auth, config.key, 'create') && (
                    <Link className="module-action-card" to={`${base}/create`}>
                        <span>+</span>
                        <strong>Creer</strong>
                        <small>Message, annonce ou groupe.</small>
                    </Link>
                )}
                {can(auth, config.key, 'export') && (
                    <Link className="module-action-card" to={`${base}/exports`}>
                        <span>EX</span>
                        <strong>Exporter</strong>
                        <small>Messages PDF / Excel.</small>
                    </Link>
                )}
            </section>
        );
    }

    if (config.key === 'audit') {
        return (
            <section className="module-action-grid">
                <Link className="module-action-card" to={`${base}/accounts`}>
                    <span><MenuIcon name={config.icon} /></span>
                    <strong>Comptes</strong>
                    <small>{counts.accounts ?? 0} compte(s) verrouille(s).</small>
                </Link>
                <Link className="module-action-card" to={`${base}/access-reviews`}>
                    <span>RV</span>
                    <strong>Revues d&apos;acces</strong>
                    <small>{counts.reviews ?? 0} en attente.</small>
                </Link>
                <Link className="module-action-card" to={`${base}/sessions`}>
                    <span>SS</span>
                    <strong>Sessions</strong>
                    <small>{counts.sessions ?? 0} session(s) active(s).</small>
                </Link>
                <Link className="module-action-card" to={`${base}/alerts`}>
                    <span>AL</span>
                    <strong>Alertes</strong>
                    <small>{counts.alerts ?? 0} alerte(s) ouverte(s).</small>
                </Link>
                <Link className="module-action-card" to={`${base}/policy`}>
                    <span>MFA</span>
                    <strong>Politique &amp; MFA</strong>
                    <small>{counts.noMfa ?? 0} admin(s) sans MFA.</small>
                </Link>
                <Link className="module-action-card" to={`${base}/login-logs`}>
                    <span>LG</span>
                    <strong>Logs connexion</strong>
                    <small>{counts.loginFails ?? 0} echec(s) / 24h.</small>
                </Link>
                {can(auth, config.key, 'create') && (
                    <Link className="module-action-card" to={`${base}/create`}>
                        <span>+</span>
                        <strong>Creer</strong>
                        <small>Nouvel incident de securite.</small>
                    </Link>
                )}
                {can(auth, config.key, 'export') && (
                    <Link className="module-action-card" to={`${base}/exports`}>
                        <span>CSV</span>
                        <strong>Exporter</strong>
                        <small>Logs et comptes en CSV.</small>
                    </Link>
                )}
            </section>
        );
    }

    return (
        <section className="module-action-grid">
            <Link className="module-action-card" to={`${base}/records`}>
                <span><MenuIcon name={config.icon} /></span>
                <strong>Consulter le registre</strong>
                <small>{counts.records ?? 0} {config.recordLabel}(s) disponible(s).</small>
            </Link>
            {can(auth, config.key, 'create') && (
                <Link className="module-action-card" to={`${base}/create`}>
                    <span>+</span>
                    <strong>{config.createLabel}</strong>
                    <small>Formulaire dedie, separe de la consultation.</small>
                </Link>
            )}
            {can(auth, config.key, 'export') && (
                <Link className="module-action-card" to={`${base}/exports`}>
                    <span>EX</span>
                    <strong>Exporter</strong>
                    <small>PDF / Excel selon le perimetre du module.</small>
                </Link>
            )}
        </section>
    );
}

export function ResourceEmpty({ title, text, actionTo, actionLabel }) {
    return (
        <div className="admin-empty">
            <strong>{title}</strong>
            <p>{text}</p>
            {actionTo && actionLabel ? <Link className="primary-button" to={actionTo}>{actionLabel}</Link> : null}
        </div>
    );
}
