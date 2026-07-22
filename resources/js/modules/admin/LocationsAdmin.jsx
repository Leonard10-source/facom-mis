import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, validationSummary } from '../../api/client';
import { RegistryDrawer } from '../../components/shared/RegistryDrawer';
import { Button } from '../../components/ui/Button';
import { useToast } from '../../components/ui/ToastProvider';
import { useAuth } from '../../hooks/useAuth';
import { can } from '../../utils/permissions';

const emptyFilters = { search: '', country: '', status: '' };

const LOCATION_FIELDS = [
    { name: 'code', label: 'Code', type: 'text', required: true },
    { name: 'name', label: 'Nom', type: 'text', required: true },
    { name: 'city', label: 'Ville', type: 'text' },
    { name: 'country', label: 'Pays', type: 'text', required: true },
    { name: 'description', label: 'Description', type: 'textarea' },
    { name: 'is_active', label: 'Statut', type: 'select', options: [['1', 'Active'], ['0', 'Inactive']] },
];

export function LocationsList() {
    const { auth } = useAuth();
    const toast = useToast();
    const [locations, setLocations] = useState([]);
    const [filters, setFilters] = useState(emptyFilters);
    const [loading, setLoading] = useState(true);
    const [detail, setDetail] = useState(null);
    const [editing, setEditing] = useState(false);
    const [submitting, setSubmitting] = useState(false);

    const canUpdate = can(auth, 'settings', 'update');
    const canDelete = can(auth, 'settings', 'delete');

    async function load() {
        setLoading(true);
        try {
            setLocations((await api('/locations')).locations || []);
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => { load(); }, []);

    const filteredLocations = useMemo(() => locations.filter((location) => {
        const search = filters.search.toLowerCase().trim();
        const haystack = [location.code, location.name, location.city, location.country, location.description]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
        const status = location.is_active ? 'active' : 'inactive';

        return (!search || haystack.includes(search))
            && (!filters.country || location.country === filters.country)
            && (!filters.status || status === filters.status);
    }), [filters, locations]);

    const countries = useMemo(
        () => [...new Set(locations.map((location) => location.country).filter(Boolean))].sort(),
        [locations],
    );

    const stats = useMemo(() => {
        const active = locations.filter((location) => location.is_active).length;
        return {
            total: locations.length,
            active,
            inactive: locations.length - active,
            countries: countries.length,
            shown: filteredLocations.length,
        };
    }, [locations, countries.length, filteredLocations.length]);

    function openRecord(location, startEditing = false) {
        setDetail({
            ...location,
            is_active: location.is_active ? '1' : '0',
        });
        setEditing(startEditing && canUpdate);
    }

    async function saveRecord(payload) {
        if (!detail?.id || !canUpdate) return;
        setSubmitting(true);
        try {
            const response = await api(`/locations/${detail.id}`, {
                method: 'PUT',
                body: {
                    ...payload,
                    code: String(payload.code || '').toUpperCase().trim(),
                    is_active: payload.is_active === true || payload.is_active === '1' || payload.is_active === 1,
                },
            });
            const updated = response.location || { ...detail, ...payload };
            setDetail({ ...updated, is_active: updated.is_active ? '1' : '0' });
            setEditing(false);
            toast.success('Localisation mise a jour.');
            await load();
        } catch (error) {
            toast.error(validationSummary(error));
        } finally {
            setSubmitting(false);
        }
    }

    async function deleteRecord(location) {
        if (!canDelete) {
            toast.info('Suppression non autorisee.');
            return;
        }
        if (!window.confirm(`Confirmer la suppression de « ${location.name} » ?`)) return;

        try {
            const response = await api(`/locations/${location.id}`, { method: 'DELETE' });
            toast.success(response.message || 'Localisation supprimee.');
            if (detail?.id === location.id) {
                setDetail(null);
                setEditing(false);
            }
            await load();
        } catch (error) {
            toast.error(validationSummary(error));
        }
    }

    return (
        <div className="admin-workspace locations-workspace">
            <section className="roles-hero admin-hero locations-hero">
                <div>
                    <p className="eyebrow">Couverture terrain</p>
                    <h3>Localisations operationnelles</h3>
                    <p>Cartographiez les sites, antennes et zones FACOM pour rattacher utilisateurs et activites.</p>
                </div>
                <div className="roles-hero-meta">
                    <Link className="primary-button" to="/admin/locations/create">Nouvelle localisation</Link>
                    <small>{stats.shown} affichee(s) / {stats.total}</small>
                </div>
            </section>

            <section className="permission-insights" aria-label="Indicateurs localisations">
                <article>
                    <span>Sites</span>
                    <strong>{stats.total}</strong>
                    <small>enregistres</small>
                </article>
                <article className="success">
                    <span>Actives</span>
                    <strong>{stats.active}</strong>
                    <small>{stats.inactive} inactive(s)</small>
                </article>
                <article>
                    <span>Pays</span>
                    <strong>{stats.countries}</strong>
                    <small>couverts</small>
                </article>
            </section>

            <section className="roles-toolbar">
                <div className="roles-search">
                    <label htmlFor="filter-locations-search">Rechercher</label>
                    <input
                        id="filter-locations-search"
                        value={filters.search}
                        onChange={(e) => setFilters({ ...filters, search: e.target.value })}
                        placeholder="Code, nom, ville, pays..."
                    />
                </div>
                <div className="admin-filter-grid">
                    <label htmlFor="filter-locations-country">Pays
                        <select id="filter-locations-country" value={filters.country} onChange={(e) => setFilters({ ...filters, country: e.target.value })}>
                            <option value="">Tous les pays</option>
                            {countries.map((country) => <option key={country}>{country}</option>)}
                        </select>
                    </label>
                    <label htmlFor="filter-locations-status">Statut
                        <select id="filter-locations-status" value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })}>
                            <option value="">Tous</option>
                            <option value="active">Actives</option>
                            <option value="inactive">Inactives</option>
                        </select>
                    </label>
                    <button className="ghost-button" type="button" onClick={() => setFilters(emptyFilters)}>Reinitialiser</button>
                </div>
            </section>

            <section className="admin-directory-card">
                <div className="admin-directory-head">
                    <div>
                        <strong>Registre des localisations</strong>
                        <small>{loading ? 'Chargement...' : `${filteredLocations.length} resultat(s)`}</small>
                    </div>
                </div>

                {loading && <p className="loading">Chargement des localisations...</p>}

                {!loading && filteredLocations.length === 0 && (
                    <div className="admin-empty">
                        <strong>Aucune localisation trouvee</strong>
                        <p>Ajustez les filtres ou creez un nouveau site.</p>
                        <Link className="primary-button" to="/admin/locations/create">Creer une localisation</Link>
                    </div>
                )}

                {!loading && filteredLocations.length > 0 && (
                    <div className="location-card-grid">
                        {filteredLocations.map((location) => (
                            <article className={`location-card${location.is_active ? '' : ' inactive'}`} key={location.id}>
                                <div className="location-card-top">
                                    <span className="location-code">{location.code}</span>
                                    <i className={location.is_active ? 'status-pill success' : 'status-pill danger'}>
                                        {location.is_active ? 'Active' : 'Inactive'}
                                    </i>
                                </div>
                                <h4>{location.name}</h4>
                                <p>{[location.city, location.country].filter(Boolean).join(' · ') || 'Localisation non detaillee'}</p>
                                {location.description ? <small>{location.description}</small> : <small>Aucune description</small>}
                                <div className="table-actions registry-row-actions location-card-actions">
                                    <button className="ghost-button button-sm" type="button" onClick={() => openRecord(location, false)}>Voir</button>
                                    {canUpdate && (
                                        <button className="ghost-button button-sm" type="button" onClick={() => openRecord(location, true)}>Edit</button>
                                    )}
                                    {canDelete && (
                                        <button className="danger-button button-sm" type="button" onClick={() => deleteRecord(location)}>Suppr.</button>
                                    )}
                                </div>
                            </article>
                        ))}
                    </div>
                )}
            </section>

            <RegistryDrawer
                open={Boolean(detail)}
                record={detail}
                editing={editing}
                fields={LOCATION_FIELDS}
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

export function LocationsCreate() {
    const toast = useToast();
    const navigate = useNavigate();
    const [form, setForm] = useState({
        code: '',
        name: '',
        city: '',
        country: 'RDC',
        description: '',
        is_active: true,
    });
    const [submitting, setSubmitting] = useState(false);

    async function submit(event) {
        event.preventDefault();
        setSubmitting(true);
        try {
            await api('/locations', {
                method: 'POST',
                body: {
                    ...form,
                    code: String(form.code || '').toUpperCase().trim(),
                    is_active: Boolean(form.is_active),
                },
            });
            toast.success('Localisation creee.');
            navigate('/admin/locations/list');
        } catch (error) {
            toast.error(validationSummary(error));
        } finally {
            setSubmitting(false);
        }
    }

    return (
        <form className="admin-workspace admin-create-page" onSubmit={submit}>
            <section className="roles-hero admin-hero locations-hero">
                <div>
                    <p className="eyebrow">Nouveau site</p>
                    <h3>Creer une localisation</h3>
                    <p>Ajoutez une antenne ou zone operationnelle pour structurer le rattachement des equipes.</p>
                </div>
                <div className="roles-hero-meta">
                    <span className="role-chip">{form.code || 'CODE'}</span>
                    <small>{form.is_active ? 'Site actif' : 'Site inactif'} · {form.country || 'Pays'}</small>
                </div>
            </section>

            <section className="admin-form-card">
                <div className="admin-form-section">
                    <div className="admin-form-section-head">
                        <strong>Identification</strong>
                        <small>Code unique et libelle du site</small>
                    </div>
                    <div className="admin-form-grid">
                        <label htmlFor="location-code">Code
                            <input
                                id="location-code"
                                value={form.code}
                                onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                                required
                                placeholder="Ex. GOM-01"
                            />
                        </label>
                        <label htmlFor="location-name">Nom
                            <input
                                id="location-name"
                                value={form.name}
                                onChange={(e) => setForm({ ...form, name: e.target.value })}
                                required
                                placeholder="Ex. Antenne Goma"
                            />
                        </label>
                    </div>
                </div>

                <div className="admin-form-section">
                    <div className="admin-form-section-head">
                        <strong>Geographie</strong>
                        <small>Ville, pays et description operationnelle</small>
                    </div>
                    <div className="admin-form-grid">
                        <label htmlFor="location-city">Ville
                            <input id="location-city" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} placeholder="Ex. Goma" />
                        </label>
                        <label htmlFor="location-country">Pays
                            <input id="location-country" value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value })} required placeholder="Ex. RDC" />
                        </label>
                        <label htmlFor="location-description" className="span-2">Description
                            <textarea
                                id="location-description"
                                value={form.description}
                                onChange={(e) => setForm({ ...form, description: e.target.value })}
                                rows={4}
                                placeholder="Perimetre, zone d'intervention, notes..."
                            />
                        </label>
                        <label htmlFor="location-active">Statut
                            <select id="location-active" value={form.is_active ? '1' : '0'} onChange={(e) => setForm({ ...form, is_active: e.target.value === '1' })}>
                                <option value="1">Active</option>
                                <option value="0">Inactive</option>
                            </select>
                        </label>
                    </div>
                </div>
            </section>

            <div className="roles-savebar dirty">
                <div>
                    <strong>Pret a enregistrer</strong>
                    <small>{form.name || 'Nouvelle localisation'} · {form.code || 'sans code'}</small>
                </div>
                <div className="roles-savebar-actions">
                    <Button type="button" variant="ghost" onClick={() => navigate('/admin/locations/list')} disabled={submitting}>Annuler</Button>
                    <Button loading={submitting}>Creer la localisation</Button>
                </div>
            </div>
        </form>
    );
}
