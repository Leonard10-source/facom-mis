import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, validationSummary } from '../../api/client';
import { RegistryDrawer } from '../../components/shared/RegistryDrawer';
import { Button } from '../../components/ui/Button';
import { useToast } from '../../components/ui/ToastProvider';
import { useAuth } from '../../hooks/useAuth';
import { can } from '../../utils/permissions';

const roleOptions = [
    { key: 'Admin', label: 'Admin', summary: 'Gouvernance', tone: 'admin' },
    { key: 'Manager', label: 'Manager', summary: 'Pilotage', tone: 'manager' },
    { key: 'Agent', label: 'Agent', summary: 'Operations', tone: 'agent' },
    { key: 'Viewer', label: 'Viewer', summary: 'Lecture', tone: 'viewer' },
];

const emptyFilters = { search: '', role: '', location_id: '', status: '' };

const USER_FIELDS = [
    { name: 'name', label: 'Nom complet', type: 'text', required: true },
    { name: 'email', label: 'Email', type: 'email', required: true },
    { name: 'role', label: 'Role', type: 'select', options: [['Super Admin', 'Super Admin'], ...roleOptions.map((r) => [r.key, r.label])] },
    { name: 'job_title', label: 'Fonction', type: 'text' },
    { name: 'phone', label: 'Telephone', type: 'text' },
    { name: 'location_id', label: 'Localisation', type: 'location' },
    { name: 'is_active', label: 'Statut', type: 'select', options: [['1', 'Actif'], ['0', 'Inactif']] },
];

function initials(name = '') {
    return name
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part[0]?.toUpperCase() || '')
        .join('') || 'U';
}

function formatLogin(value) {
    if (!value) return 'Jamais connecte';
    return new Date(value).toLocaleString('fr-FR');
}

export function UsersList() {
    const { auth } = useAuth();
    const toast = useToast();
    const [users, setUsers] = useState([]);
    const [locations, setLocations] = useState([]);
    const [filters, setFilters] = useState(emptyFilters);
    const [loading, setLoading] = useState(true);
    const [detail, setDetail] = useState(null);
    const [editing, setEditing] = useState(false);
    const [submitting, setSubmitting] = useState(false);

    const canUpdate = can(auth, 'settings', 'update');
    const canDelete = can(auth, 'settings', 'delete');
    const canLock = can(auth, 'audit', 'update');
    const currentUserId = auth?.user?.id;

    async function load() {
        setLoading(true);
        try {
            const [userResponse, locationResponse] = await Promise.all([
                api('/users'),
                api('/locations').catch(() => ({ locations: [] })),
            ]);
            setUsers(userResponse.users || []);
            setLocations(locationResponse.locations || []);
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => { load(); }, []);

    const filteredUsers = useMemo(() => users.filter((user) => {
        const search = filters.search.toLowerCase().trim();
        const haystack = [user.name, user.email, user.role, user.job_title, user.phone, user.location?.name]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
        const locked = Boolean(user.locked_at);
        const status = locked ? 'locked' : (user.is_active ? 'active' : 'inactive');

        return (!search || haystack.includes(search))
            && (!filters.role || user.role === filters.role)
            && (!filters.location_id || String(user.location_id || '') === String(filters.location_id))
            && (!filters.status || status === filters.status);
    }), [filters, users]);

    const stats = useMemo(() => {
        const active = users.filter((user) => user.is_active && !user.locked_at).length;
        const locked = users.filter((user) => user.locked_at).length;
        const admins = users.filter((user) => ['Admin', 'Super Admin'].includes(user.role)).length;
        return {
            total: users.length,
            active,
            inactive: users.length - active - locked,
            locked,
            admins,
            shown: filteredUsers.length,
        };
    }, [users, filteredUsers.length]);

    function openRecord(user, startEditing = false) {
        setDetail({
            ...user,
            location_id: user.location_id || user.location?.id || '',
            is_active: user.is_active ? '1' : '0',
        });
        setEditing(startEditing && canUpdate);
    }

    async function saveRecord(payload) {
        if (!detail?.id || !canUpdate) return;
        setSubmitting(true);
        try {
            const response = await api(`/users/${detail.id}`, {
                method: 'PUT',
                body: {
                    name: payload.name,
                    email: payload.email,
                    role: payload.role,
                    job_title: payload.job_title || null,
                    phone: payload.phone || null,
                    location_id: payload.location_id || null,
                    is_active: payload.is_active === true || payload.is_active === '1' || payload.is_active === 1,
                },
            });
            const updated = response.user || { ...detail, ...payload };
            setDetail({
                ...updated,
                location_id: updated.location_id || updated.location?.id || '',
                is_active: updated.is_active ? '1' : '0',
            });
            setEditing(false);
            toast.success('Utilisateur mis a jour.');
            await load();
        } catch (error) {
            toast.error(validationSummary(error));
        } finally {
            setSubmitting(false);
        }
    }

    async function deleteRecord(user) {
        if (!canDelete) {
            toast.info('Suppression non autorisee.');
            return;
        }
        if (!window.confirm(`Confirmer la suppression de « ${user.name} » ?`)) return;

        try {
            const response = await api(`/users/${user.id}`, { method: 'DELETE' });
            toast.success(response.message || 'Utilisateur supprime.');
            if (detail?.id === user.id) {
                setDetail(null);
                setEditing(false);
            }
            await load();
        } catch (error) {
            toast.error(validationSummary(error));
        }
    }

    async function toggleLock(user) {
        if (!canLock || user.id === currentUserId) return;
        const locked = Boolean(user.locked_at);
        let reason = 'Verrouille par un administrateur.';
        if (locked) {
            if (!window.confirm(`Deverrouiller « ${user.name} » ?`)) return;
        } else {
            const prompted = window.prompt('Motif du verrouillage (optionnel) :', reason);
            if (prompted === null) return;
            reason = prompted || reason;
        }

        setSubmitting(true);
        try {
            const response = await api(`/users/${user.id}/lock`, {
                method: 'POST',
                body: locked ? { locked: false } : { locked: true, reason },
            });
            toast.success(response.message || (locked ? 'Compte deverrouille.' : 'Compte verrouille.'));
            if (detail?.id === user.id) {
                setDetail((current) => (current ? {
                    ...current,
                    ...(response.user || {}),
                    is_active: (response.user?.is_active ?? current.is_active) ? '1' : '0',
                } : current));
            }
            await load();
        } catch (error) {
            toast.error(validationSummary(error));
        } finally {
            setSubmitting(false);
        }
    }

    return (
        <div className="admin-workspace users-workspace">
            <section className="roles-hero admin-hero">
                <div>
                    <p className="eyebrow">Annuaire</p>
                    <h3>Utilisateurs & comptes d'acces</h3>
                    <p>Consultez, filtrez et pilotez les comptes FACOM avec une vue claire sur roles, sites et activite.</p>
                </div>
                <div className="roles-hero-meta">
                    <Link className="primary-button" to="/admin/users/create">Nouveau compte</Link>
                    <small>{stats.shown} affiche(s) / {stats.total}</small>
                </div>
            </section>

            <section className="permission-insights" aria-label="Indicateurs utilisateurs">
                <article>
                    <span>Comptes</span>
                    <strong>{stats.total}</strong>
                    <small>au total</small>
                </article>
                <article className="success">
                    <span>Actifs</span>
                    <strong>{stats.active}</strong>
                    <small>{stats.inactive} inactif(s)</small>
                </article>
                <article className="warning">
                    <span>Admins</span>
                    <strong>{stats.admins}</strong>
                    <small>droits eleves</small>
                </article>
                <article className={stats.locked ? 'danger' : undefined}>
                    <span>Verrouilles</span>
                    <strong>{stats.locked}</strong>
                    <small>securite</small>
                </article>
            </section>

            <section className="roles-toolbar">
                <div className="roles-search">
                    <label htmlFor="filter-users-search">Rechercher</label>
                    <input
                        id="filter-users-search"
                        value={filters.search}
                        onChange={(e) => setFilters({ ...filters, search: e.target.value })}
                        placeholder="Nom, email, fonction, telephone..."
                    />
                </div>
                <div className="admin-filter-grid">
                    <label htmlFor="filter-users-role">Role
                        <select id="filter-users-role" value={filters.role} onChange={(e) => setFilters({ ...filters, role: e.target.value })}>
                            <option value="">Tous les roles</option>
                            {['Super Admin', ...roleOptions.map((role) => role.key)].map((role) => <option key={role} value={role}>{role}</option>)}
                        </select>
                    </label>
                    <label htmlFor="filter-users-location">Localisation
                        <select id="filter-users-location" value={filters.location_id} onChange={(e) => setFilters({ ...filters, location_id: e.target.value })}>
                            <option value="">Toutes</option>
                            {locations.map((location) => <option key={location.id} value={location.id}>{location.name}</option>)}
                        </select>
                    </label>
                    <label htmlFor="filter-users-status">Statut
                        <select id="filter-users-status" value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })}>
                            <option value="">Tous</option>
                            <option value="active">Actifs</option>
                            <option value="inactive">Inactifs</option>
                            <option value="locked">Verrouilles</option>
                        </select>
                    </label>
                    <button className="ghost-button" type="button" onClick={() => setFilters(emptyFilters)}>Reinitialiser</button>
                </div>
            </section>

            <section className="admin-directory-card">
                <div className="admin-directory-head">
                    <div>
                        <strong>Registre des utilisateurs</strong>
                        <small>{loading ? 'Chargement...' : `${filteredUsers.length} resultat(s)`}</small>
                    </div>
                </div>

                {loading && <p className="loading">Chargement des utilisateurs...</p>}

                {!loading && filteredUsers.length === 0 && (
                    <div className="admin-empty">
                        <strong>Aucun utilisateur trouve</strong>
                        <p>Ajustez les filtres ou creez un nouveau compte.</p>
                        <Link className="primary-button" to="/admin/users/create">Creer un utilisateur</Link>
                    </div>
                )}

                {!loading && filteredUsers.length > 0 && (
                    <div className="admin-directory-list">
                        {filteredUsers.map((user) => {
                            const tone = roleOptions.find((role) => role.key === user.role)?.tone
                                || (user.role === 'Super Admin' ? 'admin' : 'viewer');

                            return (
                                <article className="admin-person-row has-actions" key={user.id}>
                                    <div className="admin-person-identity">
                                        <b className={`tone-${tone}`}>{initials(user.name)}</b>
                                        <div>
                                            <strong>{user.name}</strong>
                                            <small>{user.job_title || 'Fonction non renseignee'}</small>
                                        </div>
                                    </div>
                                    <div className="admin-person-meta">
                                        <span>{user.email}</span>
                                        <small>{user.phone || 'Pas de telephone'}</small>
                                    </div>
                                    <div className="admin-person-meta">
                                        <i className={`role-chip-inline tone-${tone}`}>{user.role}</i>
                                        <small>{user.location?.name || 'Perimetre global'}</small>
                                    </div>
                                    <div className="admin-person-status">
                                        <i className={user.locked_at ? 'status-pill danger' : (user.is_active ? 'status-pill success' : 'status-pill danger')}>
                                            {user.locked_at ? 'Verrouille' : (user.is_active ? 'Actif' : 'Inactif')}
                                        </i>
                                        <small>{user.locked_at ? (user.locked_reason || 'Compte verrouille') : formatLogin(user.last_login_at)}</small>
                                    </div>
                                    <div className="table-actions registry-row-actions">
                                        <button className="ghost-button button-sm" type="button" onClick={() => openRecord(user, false)}>Voir</button>
                                        {canUpdate && (
                                            <button className="ghost-button button-sm" type="button" onClick={() => openRecord(user, true)}>Edit</button>
                                        )}
                                        {canLock && user.id !== currentUserId && (
                                            <button
                                                className={`${user.locked_at ? 'primary-button' : 'danger-button'} button-sm`}
                                                type="button"
                                                disabled={submitting}
                                                onClick={() => toggleLock(user)}
                                            >
                                                {user.locked_at ? 'Deverrouiller' : 'Verrouiller'}
                                            </button>
                                        )}
                                        {canDelete && (
                                            <button className="danger-button button-sm" type="button" onClick={() => deleteRecord(user)}>Suppr.</button>
                                        )}
                                    </div>
                                </article>
                            );
                        })}
                    </div>
                )}
            </section>

            <RegistryDrawer
                open={Boolean(detail)}
                record={detail}
                editing={editing}
                fields={USER_FIELDS}
                locations={locations}
                canEdit={canUpdate}
                submitting={submitting}
                title={detail?.name}
                onClose={() => { setDetail(null); setEditing(false); }}
                onEdit={() => setEditing(true)}
                onCancelEdit={() => setEditing(false)}
                onSave={saveRecord}
            />
        </div>
    );
}

export function UsersCreate() {
    const { auth } = useAuth();
    const toast = useToast();
    const navigate = useNavigate();
    const [locations, setLocations] = useState([]);
    const [form, setForm] = useState({
        role: 'Agent',
        is_active: true,
        location_id: '',
        name: '',
        email: '',
        password: '',
        phone: '',
        job_title: '',
    });
    const [submitting, setSubmitting] = useState(false);

    const availableRoles = useMemo(() => {
        const base = [...roleOptions];
        if (auth?.user?.role === 'Super Admin') {
            base.unshift({ key: 'Super Admin', label: 'Super Admin', summary: 'Controle total', tone: 'admin' });
        }
        return base;
    }, [auth?.user?.role]);

    useEffect(() => {
        api('/locations')
            .then((response) => setLocations(response.locations || []))
            .catch(() => setLocations([]));
    }, []);

    async function submit(event) {
        event.preventDefault();
        setSubmitting(true);
        try {
            await api('/users', {
                method: 'POST',
                body: {
                    ...form,
                    location_id: form.location_id || null,
                    is_active: Boolean(form.is_active),
                },
            });
            toast.success('Utilisateur cree.');
            navigate('/admin/users/list');
        } catch (error) {
            toast.error(validationSummary(error));
        } finally {
            setSubmitting(false);
        }
    }

    return (
        <form className="admin-workspace admin-create-page" onSubmit={submit}>
            <section className="roles-hero admin-hero">
                <div>
                    <p className="eyebrow">Provisionnement</p>
                    <h3>Creer un utilisateur</h3>
                    <p>Configurez l'identite, le role et le perimetre du compte avant activation.</p>
                </div>
                <div className="roles-hero-meta">
                    <span className={`role-chip tone-${roleOptions.find((role) => role.key === form.role)?.tone || 'admin'}`}>{form.role}</span>
                    <small>Compte {form.is_active ? 'actif' : 'inactif'} a la creation</small>
                </div>
            </section>

            <section className="admin-form-card">
                <div className="admin-form-section">
                    <div className="admin-form-section-head">
                        <strong>Identite</strong>
                        <small>Informations de connexion et contact</small>
                    </div>
                    <div className="admin-form-grid">
                        <label htmlFor="user-name">Nom complet
                            <input id="user-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required placeholder="Ex. Amina Kabongo" />
                        </label>
                        <label htmlFor="user-email">Email professionnel
                            <input id="user-email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required placeholder="prenom.nom@facom.org" />
                        </label>
                        <label htmlFor="user-phone">Telephone
                            <input id="user-phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="+243 ..." />
                        </label>
                        <label htmlFor="user-job">Fonction
                            <input id="user-job" value={form.job_title} onChange={(e) => setForm({ ...form, job_title: e.target.value })} placeholder="Ex. Officier MEAL" />
                        </label>
                    </div>
                </div>

                <div className="admin-form-section">
                    <div className="admin-form-section-head">
                        <strong>Securite</strong>
                        <small>Mot de passe robuste obligatoire (12+ car., majuscule, chiffre, symbole)</small>
                    </div>
                    <div className="admin-form-grid">
                        <label htmlFor="user-password" className="span-2">Mot de passe temporaire
                            <input id="user-password" type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required autoComplete="new-password" />
                        </label>
                    </div>
                </div>

                <div className="admin-form-section">
                    <div className="admin-form-section-head">
                        <strong>Role & perimetre</strong>
                        <small>Choisissez le niveau d'acces et la localisation rattachee</small>
                    </div>
                    <div className="role-cards admin-role-picker" role="radiogroup" aria-label="Role utilisateur">
                        {availableRoles.map((role) => (
                            <button
                                key={role.key}
                                type="button"
                                className={`role-card tone-${role.tone}${form.role === role.key ? ' active' : ''}`}
                                onClick={() => setForm({ ...form, role: role.key })}
                                aria-pressed={form.role === role.key}
                            >
                                <span aria-hidden="true">{role.label.slice(0, 1)}</span>
                                <strong>{role.label}</strong>
                                <small>{role.summary}</small>
                            </button>
                        ))}
                    </div>
                    <div className="admin-form-grid" style={{ marginTop: 14 }}>
                        <label htmlFor="user-location">Localisation
                            <select id="user-location" value={form.location_id} onChange={(e) => setForm({ ...form, location_id: e.target.value })}>
                                <option value="">Perimetre global</option>
                                {locations.map((location) => <option key={location.id} value={location.id}>{location.name}</option>)}
                            </select>
                        </label>
                        <label htmlFor="user-active">Statut initial
                            <select id="user-active" value={form.is_active ? '1' : '0'} onChange={(e) => setForm({ ...form, is_active: e.target.value === '1' })}>
                                <option value="1">Actif</option>
                                <option value="0">Inactif</option>
                            </select>
                        </label>
                    </div>
                </div>
            </section>

            <div className="roles-savebar dirty">
                <div>
                    <strong>Pret a provisionner</strong>
                    <small>{form.name || 'Nouvel utilisateur'} · {form.role}</small>
                </div>
                <div className="roles-savebar-actions">
                    <Button type="button" variant="ghost" onClick={() => navigate('/admin/users/list')} disabled={submitting}>Annuler</Button>
                    <Button loading={submitting}>Creer l'utilisateur</Button>
                </div>
            </div>
        </form>
    );
}
