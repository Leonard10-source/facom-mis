import { useEffect, useMemo, useState } from 'react';
import { api, validationSummary } from '../../api/client';
import { Button } from '../../components/ui/Button';
import { MenuIcon } from '../../components/shared/MenuIcon';
import { useToast } from '../../components/ui/ToastProvider';
import { useAuth } from '../../hooks/useAuth';
import { groupMenusByDomain } from '../../navigation/facomNavigation';

const roles = [
    {
        key: 'Admin',
        label: 'Admin',
        summary: 'Gouvernance complete',
        detail: 'Configuration, securite et droits eleves.',
        tone: 'admin',
    },
    {
        key: 'Manager',
        label: 'Manager',
        summary: 'Pilotage & validation',
        detail: 'Supervision operationnelle et approvals.',
        tone: 'manager',
    },
    {
        key: 'Agent',
        label: 'Agent',
        summary: 'Saisie terrain',
        detail: 'Creation et mise a jour des dossiers.',
        tone: 'agent',
    },
    {
        key: 'Viewer',
        label: 'Viewer',
        summary: 'Lecture seule',
        detail: 'Consultation et exports limites.',
        tone: 'viewer',
    },
];

const abilities = [
    { key: 'read', label: 'Lire', hint: 'Consulter' },
    { key: 'create', label: 'Creer', hint: 'Ajouter' },
    { key: 'update', label: 'Modifier', hint: 'Editer' },
    { key: 'delete', label: 'Supprimer', hint: 'Retirer' },
    { key: 'approve', label: 'Approuver', hint: 'Valider' },
    { key: 'export', label: 'Exporter', hint: 'PDF/Excel' },
];

const emptyAbilities = () => Object.fromEntries(abilities.map((ability) => [ability.key, false]));

function normalizeMatrix(matrix = {}) {
    const normalized = {};

    Object.entries(matrix || {}).forEach(([menuId, row]) => {
        const next = emptyAbilities();
        abilities.forEach((ability) => {
            next[ability.key] = Boolean(row?.[ability.key]);
        });
        normalized[String(menuId)] = next;
    });

    return normalized;
}

function serializeMatrix(matrix = {}) {
    const normalized = normalizeMatrix(matrix);
    const ordered = {};

    Object.keys(normalized)
        .sort((left, right) => Number(left) - Number(right))
        .forEach((key) => {
            ordered[key] = normalized[key];
        });

    return JSON.stringify(ordered);
}

function countGrants(matrix = {}) {
    return Object.values(matrix).reduce((total, row) => (
        total + abilities.filter((ability) => Boolean(row?.[ability.key])).length
    ), 0);
}

function modulesWithAccess(matrix = {}) {
    return Object.values(matrix).filter((row) => abilities.some((ability) => Boolean(row?.[ability.key]))).length;
}

function sensitiveGrants(matrix = {}) {
    return Object.values(matrix).filter((row) => Boolean(row?.delete) || Boolean(row?.approve)).length;
}

export default function PermissionsAdmin() {
    const { auth, refresh } = useAuth();
    const toast = useToast();
    const [role, setRole] = useState('Agent');
    const [menus, setMenus] = useState(auth.menus || []);
    const [values, setValues] = useState({});
    const [baseline, setBaseline] = useState('{}');
    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [search, setSearch] = useState('');
    const [domainFilter, setDomainFilter] = useState('all');
    const [collapsed, setCollapsed] = useState({});

    const dirty = useMemo(() => serializeMatrix(values) !== baseline, [values, baseline]);

    const domains = useMemo(() => {
        const grouped = groupMenusByDomain(menus);
        const knownKeys = new Set(grouped.flatMap((domain) => domain.items.map((item) => item.key)));
        const orphans = menus.filter((menu) => !knownKeys.has(menu.key));

        if (orphans.length === 0) return grouped;

        return [
            ...grouped,
            {
                key: 'other',
                label: 'Autres modules',
                shortLabel: 'Autres',
                description: 'Menus hors domaines standards',
                icon: 'settings',
                accent: 'blue',
                items: orphans,
            },
        ];
    }, [menus]);

    const filteredDomains = useMemo(() => {
        const needle = search.trim().toLowerCase();

        return domains
            .filter((domain) => domainFilter === 'all' || domain.key === domainFilter)
            .map((domain) => ({
                ...domain,
                items: domain.items.filter((menu) => {
                    if (!needle) return true;
                    return [menu.name, menu.key, domain.label].filter(Boolean).join(' ').toLowerCase().includes(needle);
                }),
            }))
            .filter((domain) => domain.items.length > 0);
    }, [domains, domainFilter, search]);

    const stats = useMemo(() => {
        const totalCells = Math.max(menus.length * abilities.length, 1);
        const grants = countGrants(values);
        const enabled = modulesWithAccess(values);

        return {
            enabled,
            grants,
            coverage: Math.round((grants / totalCells) * 100),
            sensitive: sensitiveGrants(values),
            modules: menus.length,
        };
    }, [values, menus.length]);

    async function loadMatrix(nextRole = role) {
        setLoading(true);
        try {
            const response = await api(`/permissions?role=${encodeURIComponent(nextRole)}`);
            const matrix = normalizeMatrix(response.role_matrix || {});
            setMenus(response.menus || auth.menus || []);
            setValues(matrix);
            setBaseline(serializeMatrix(matrix));
        } catch (error) {
            toast.error(validationSummary(error));
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        loadMatrix(role);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [role]);

    function selectRole(nextRole) {
        if (nextRole === role) return;
        if (dirty && !window.confirm('Modifications non enregistrees. Changer de role ?')) return;
        setRole(nextRole);
        setSearch('');
    }

    function toggle(menuId, ability) {
        const key = String(menuId);
        setValues((current) => {
            const row = { ...(current[key] || emptyAbilities()) };
            row[ability] = !row[ability];
            return { ...current, [key]: row };
        });
    }

    function setRow(menuId, preset) {
        const key = String(menuId);
        const next = emptyAbilities();
        if (preset === 'readonly') next.read = true;
        if (preset === 'full') abilities.forEach((ability) => { next[ability.key] = true; });
        setValues((current) => ({ ...current, [key]: next }));
    }

    function setColumn(ability, enabled) {
        setValues((current) => {
            const next = { ...current };
            filteredDomains.forEach((domain) => {
                domain.items.forEach((menu) => {
                    const key = String(menu.id);
                    next[key] = {
                        ...(next[key] || emptyAbilities()),
                        [ability]: enabled,
                    };
                });
            });
            return next;
        });
    }

    function resetChanges() {
        if (!dirty) {
            toast.info('Aucune modification a annuler.');
            return;
        }

        setValues(normalizeMatrix(JSON.parse(baseline)));
        toast.success('Modifications annulees.');
    }

    async function savePermissions() {
        if (loading || submitting) return;

        if (!dirty) {
            toast.info('Aucune modification a enregistrer.');
            return;
        }

        setSubmitting(true);
        try {
            const response = await api('/permissions/sync', {
                method: 'POST',
                body: { role, permissions: values },
            });
            const matrix = normalizeMatrix(response.role_matrix || values);
            setValues(matrix);
            setBaseline(serializeMatrix(matrix));
            await refresh();
            toast.success(`Droits ${role} synchronises.`);
        } catch (error) {
            toast.error(validationSummary(error));
        } finally {
            setSubmitting(false);
        }
    }

    async function submit(event) {
        event.preventDefault();
        await savePermissions();
    }

    const activeRole = roles.find((item) => item.key === role) || roles[0];

    return (
        <form className="roles-access-page" onSubmit={submit}>
            <section className="roles-hero">
                <div>
                    <p className="eyebrow">Gouvernance des acces</p>
                    <h3>Roles & matrice de permissions</h3>
                    <p>Definissez precisement ce que chaque role peut lire, creer, modifier, valider ou exporter.</p>
                </div>
                <div className="roles-hero-meta">
                    <span className={`role-chip tone-${activeRole.tone}`}>{activeRole.label}</span>
                    <small>{stats.enabled}/{stats.modules} modules actifs</small>
                </div>
            </section>

            <section className="role-cards" aria-label="Selection du role">
                {roles.map((item) => (
                    <button
                        key={item.key}
                        type="button"
                        className={`role-card tone-${item.tone}${role === item.key ? ' active' : ''}`}
                        onClick={() => selectRole(item.key)}
                        disabled={loading || submitting}
                    >
                        <span aria-hidden="true">{item.label.slice(0, 1)}</span>
                        <strong>{item.label}</strong>
                        <small>{item.summary}</small>
                        <em>{item.detail}</em>
                    </button>
                ))}
            </section>

            <section className="permission-insights" aria-label="Indicateurs d'acces">
                <article>
                    <span>Modules ouverts</span>
                    <strong>{stats.enabled}</strong>
                    <small>sur {stats.modules} menus</small>
                </article>
                <article className="success">
                    <span>Droits accordes</span>
                    <strong>{stats.grants}</strong>
                    <small>{stats.coverage}% de couverture</small>
                </article>
                <article className={stats.sensitive > 0 ? 'warning' : 'success'}>
                    <span>Droits sensibles</span>
                    <strong>{stats.sensitive}</strong>
                    <small>suppression ou approbation</small>
                </article>
            </section>

            <section className="roles-toolbar">
                <div className="roles-search">
                    <label htmlFor="permission-search">Rechercher un module</label>
                    <input
                        id="permission-search"
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Ex. RH, finance, beneficiaires..."
                        disabled={loading}
                    />
                </div>
                <div className="roles-domain-tabs" role="tablist" aria-label="Filtrer par domaine">
                    <button type="button" className={domainFilter === 'all' ? 'active' : undefined} onClick={() => setDomainFilter('all')}>Tous</button>
                    {domains.map((domain) => (
                        <button
                            key={domain.key}
                            type="button"
                            className={domainFilter === domain.key ? 'active' : undefined}
                            onClick={() => setDomainFilter(domain.key)}
                        >
                            {domain.shortLabel || domain.label}
                        </button>
                    ))}
                </div>
            </section>

            {loading ? <p className="loading">Chargement de la matrice...</p> : null}

            {!loading && filteredDomains.length === 0 && (
                <p className="muted empty-table">Aucun module ne correspond a votre recherche.</p>
            )}

            {!loading && filteredDomains.map((domain) => {
                const isCollapsed = Boolean(collapsed[domain.key]);

                return (
                    <section key={domain.key} className={`access-domain-card accent-${domain.accent || 'blue'}`}>
                        <button
                            type="button"
                            className="access-domain-head"
                            onClick={() => setCollapsed((current) => ({ ...current, [domain.key]: !current[domain.key] }))}
                            aria-expanded={!isCollapsed}
                        >
                            <div className="access-domain-title">
                                <span className="access-domain-icon"><MenuIcon name={domain.icon} /></span>
                                <div>
                                    <strong>{domain.label}</strong>
                                    <small>{domain.description}</small>
                                </div>
                            </div>
                            <div className="access-domain-meta">
                                <span>{domain.items.length} module(s)</span>
                                <em>{isCollapsed ? 'Ouvrir' : 'Replier'}</em>
                            </div>
                        </button>

                        {!isCollapsed && (
                            <div className="access-matrix-wrap">
                                <div className="access-matrix" role="table" aria-label={`Permissions ${domain.label}`}>
                                    <div className="access-matrix-row head" role="row">
                                        <span role="columnheader">Module</span>
                                        {abilities.map((ability) => (
                                            <span key={ability.key} role="columnheader" title={ability.hint}>
                                                <button
                                                    type="button"
                                                    className="column-toggle"
                                                    onClick={() => setColumn(ability.key, true)}
                                                    disabled={submitting}
                                                    title={`Activer ${ability.label} pour les modules visibles`}
                                                >
                                                    {ability.label}
                                                </button>
                                                <button
                                                    type="button"
                                                    className="column-clear"
                                                    onClick={() => setColumn(ability.key, false)}
                                                    disabled={submitting}
                                                    title={`Retirer ${ability.label}`}
                                                    aria-label={`Retirer ${ability.label}`}
                                                >
                                                    ×
                                                </button>
                                            </span>
                                        ))}
                                        <span role="columnheader">Presets</span>
                                    </div>

                                    {domain.items.map((menu) => {
                                        const row = values[String(menu.id)] || emptyAbilities();
                                        const activeCount = abilities.filter((ability) => Boolean(row[ability.key])).length;

                                        return (
                                            <div className="access-matrix-row" role="row" key={menu.id || menu.key}>
                                                <div className="access-module" role="cell">
                                                    <strong>{menu.name}</strong>
                                                    <small>{menu.key} · {activeCount}/{abilities.length}</small>
                                                </div>
                                                {abilities.map((ability) => (
                                                    <button
                                                        key={ability.key}
                                                        type="button"
                                                        className={`access-toggle${row[ability.key] ? ' on' : ''}${ability.key === 'delete' || ability.key === 'approve' ? ' sensitive' : ''}`}
                                                        role="switch"
                                                        aria-checked={Boolean(row[ability.key])}
                                                        aria-label={`${ability.label} — ${menu.name}`}
                                                        title={`${ability.label} — ${menu.name}`}
                                                        disabled={submitting || loading}
                                                        onClick={() => toggle(menu.id, ability.key)}
                                                    >
                                                        <span aria-hidden="true" />
                                                        <em>{ability.label}</em>
                                                    </button>
                                                ))}
                                                <div className="access-presets" role="cell">
                                                    <button type="button" onClick={() => setRow(menu.id, 'readonly')} disabled={submitting}>Lecture</button>
                                                    <button type="button" onClick={() => setRow(menu.id, 'full')} disabled={submitting}>Complet</button>
                                                    <button type="button" onClick={() => setRow(menu.id, 'none')} disabled={submitting}>Aucun</button>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        )}
                    </section>
                );
            })}

            <div className={`roles-savebar${dirty ? ' dirty' : ''}`}>
                <div>
                    <strong>{dirty ? 'Modifications en attente' : 'Matrice a jour'}</strong>
                    <small>Role {role} · {stats.grants} droit(s) actifs</small>
                </div>
                <div className="roles-savebar-actions">
                    <Button
                        type="button"
                        variant="ghost"
                        onClick={resetChanges}
                        disabled={submitting || loading}
                    >
                        Annuler
                    </Button>
                    <Button
                        type="button"
                        loading={submitting}
                        disabled={loading}
                        onClick={savePermissions}
                    >
                        Enregistrer les droits
                    </Button>
                </div>
            </div>
        </form>
    );
}
