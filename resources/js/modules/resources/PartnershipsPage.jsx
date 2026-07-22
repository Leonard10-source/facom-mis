import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { api, validationSummary } from '../../api/client';
import { Button } from '../../components/ui/Button';
import { useToast } from '../../components/ui/ToastProvider';
import { useAuth } from '../../hooks/useAuth';
import { can } from '../../utils/permissions';
import { resolveResourceConfig } from './resourceConfigs';
import { ResourceActionGrid, ResourceEmpty, ResourceShell } from './ResourceShell';

const SECTIONS = ['overview', 'records', 'contacts', 'agreements', 'renewals', 'donors', 'create', 'exports'];
const LIST_SECTIONS = ['records', 'contacts', 'agreements', 'renewals', 'donors', 'exports'];

const PARTNER_TYPES = [
    ['ngo', 'ONG'],
    ['donor', 'Bailleur'],
    ['government', 'Gouvernement'],
    ['embassy', 'Ambassade'],
    ['un', 'Agence ONU'],
    ['private', 'Prive'],
    ['academic', 'Academique'],
    ['other', 'Autre'],
];

const AGREEMENT_TYPES = [
    ['mou', 'MoU'],
    ['moa', 'MoA'],
    ['contract', 'Contrat'],
    ['framework', 'Accord-cadre'],
    ['protocol', 'Protocole'],
    ['other', 'Autre'],
];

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
    if (['active', 'approved', 'validated'].some((t) => text.includes(t))) return 'success';
    if (['closed', 'expired', 'rejected', 'archived'].some((t) => text.includes(t))) return 'danger';
    if (['draft', 'submitted', 'pending'].some((t) => text.includes(t))) return 'warning';
    return 'soft';
}

function typeLabel(type) {
    return PARTNER_TYPES.find(([value]) => value === type)?.[1] || type || '—';
}

function emptyPartnerForm() {
    return {
        name: '',
        type: 'ngo',
        contact_name: '',
        email: '',
        phone: '',
        location_id: '',
    };
}

function emptyContactForm() {
    return {
        partner_id: '',
        name: '',
        position: '',
        email: '',
        phone: '',
        is_primary: false,
    };
}

function emptyAgreementForm() {
    return {
        partner_id: '',
        project_id: '',
        code: '',
        title: '',
        agreement_type: 'mou',
        start_date: '',
        end_date: '',
        value_amount: '0',
        currency: 'USD',
        status: 'draft',
        workflow_status: 'draft',
    };
}

function emptyDonorForm() {
    return {
        name: '',
        type: 'institutional',
        email: '',
        phone: '',
        country: '',
        notes: '',
    };
}

function PartnerDrawer({
    open,
    partner,
    loading,
    projects,
    locations,
    canEdit,
    canCreate,
    busy,
    onClose,
    onSave,
    onAddContact,
    onAddAgreement,
}) {
    const [editing, setEditing] = useState(false);
    const [form, setForm] = useState(emptyPartnerForm());
    const [contactOpen, setContactOpen] = useState(false);
    const [agreementOpen, setAgreementOpen] = useState(false);
    const [contactForm, setContactForm] = useState(emptyContactForm());
    const [agreementForm, setAgreementForm] = useState(emptyAgreementForm());

    useEffect(() => {
        if (!partner) return;
        setEditing(false);
        setContactOpen(false);
        setAgreementOpen(false);
        setForm({
            name: partner.name || '',
            type: partner.type || 'ngo',
            contact_name: partner.contact_name || '',
            email: partner.email || '',
            phone: partner.phone || '',
            location_id: partner.location_id || '',
        });
        setContactForm({ ...emptyContactForm(), partner_id: partner.id });
        setAgreementForm({ ...emptyAgreementForm(), partner_id: partner.id });
    }, [partner?.id, open]);

    if (!open) return null;

    async function submitEdit(event) {
        event.preventDefault();
        await onSave({
            ...form,
            contact_name: form.contact_name || null,
            email: form.email || null,
            phone: form.phone || null,
            location_id: form.location_id || null,
        });
        setEditing(false);
    }

    async function submitContact(event) {
        event.preventDefault();
        await onAddContact({
            name: contactForm.name,
            position: contactForm.position || null,
            email: contactForm.email || null,
            phone: contactForm.phone || null,
            is_primary: Boolean(contactForm.is_primary),
        });
        setContactForm({ ...emptyContactForm(), partner_id: partner.id });
        setContactOpen(false);
    }

    async function submitAgreement(event) {
        event.preventDefault();
        await onAddAgreement({
            partner_id: partner.id,
            project_id: agreementForm.project_id || null,
            code: agreementForm.code || null,
            title: agreementForm.title,
            agreement_type: agreementForm.agreement_type || null,
            start_date: agreementForm.start_date || null,
            end_date: agreementForm.end_date || null,
            value_amount: Number(agreementForm.value_amount || 0),
            currency: agreementForm.currency,
            status: agreementForm.status,
            workflow_status: agreementForm.workflow_status,
        });
        setAgreementForm({ ...emptyAgreementForm(), partner_id: partner.id });
        setAgreementOpen(false);
    }

    return (
        <div className="drawer-backdrop" onClick={onClose} role="presentation">
            <aside className="record-drawer record-drawer-wide" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
                <div className="drawer-header">
                    <div>
                        <p className="eyebrow">{editing ? 'Edition acteur' : 'Fiche acteur'}</p>
                        <h3>{loading ? 'Chargement...' : (partner?.name || 'Partenaire')}</h3>
                        {partner?.type && <small className="drawer-subtitle">{typeLabel(partner.type)}</small>}
                    </div>
                    <div className="drawer-header-actions">
                        {!editing && canEdit && partner && !loading && (
                            <Button type="button" variant="ghost" size="sm" onClick={() => setEditing(true)}>Modifier</Button>
                        )}
                        <Button type="button" variant="ghost" size="sm" onClick={onClose}>Fermer</Button>
                    </div>
                </div>

                {loading && <p className="loading">Chargement...</p>}

                {!loading && partner && editing && (
                    <form className="drawer-edit-form" onSubmit={submitEdit}>
                        <div className="drawer-edit-grid">
                            <label className="span-2">Nom<input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></label>
                            <label>Type
                                <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
                                    {PARTNER_TYPES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                                </select>
                            </label>
                            <label>Localisation
                                <select value={form.location_id} onChange={(e) => setForm({ ...form, location_id: e.target.value })}>
                                    <option value="">—</option>
                                    {locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                                </select>
                            </label>
                            <label>Contact principal<input value={form.contact_name} onChange={(e) => setForm({ ...form, contact_name: e.target.value })} /></label>
                            <label>Email<input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
                            <label>Telephone<input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></label>
                        </div>
                        <div className="drawer-actions">
                            <Button type="button" variant="ghost" onClick={() => setEditing(false)} disabled={busy}>Annuler</Button>
                            <Button loading={busy}>Enregistrer</Button>
                        </div>
                    </form>
                )}

                {!loading && partner && !editing && (
                    <div className="drawer-body">
                        <div className="drawer-grid">
                            <div><small>Type</small><strong>{typeLabel(partner.type)}</strong></div>
                            <div><small>Localisation</small><strong>{partner.location?.name || '—'}</strong></div>
                            <div><small>Contact</small><strong>{partner.contact_name || '—'}</strong></div>
                            <div><small>Email</small><strong>{partner.email || '—'}</strong></div>
                            <div><small>Telephone</small><strong>{partner.phone || '—'}</strong></div>
                            <div><small>Accords</small><strong>{partner.agreements_count ?? partner.agreements?.length ?? 0}</strong></div>
                        </div>

                        <section className="drawer-relation">
                            <div className="drawer-relation-head">
                                <h4>Contacts protocolaires</h4>
                                <span>{partner.contacts?.length || 0}</span>
                            </div>
                            {canCreate && (
                                <div style={{ marginBottom: 10 }}>
                                    <Button type="button" size="sm" variant={contactOpen ? 'ghost' : 'primary'} onClick={() => setContactOpen((v) => !v)}>
                                        {contactOpen ? 'Fermer' : 'Ajouter un contact'}
                                    </Button>
                                </div>
                            )}
                            {contactOpen && (
                                <form className="hr-inline-form" onSubmit={submitContact}>
                                    <label>Nom<input value={contactForm.name} onChange={(e) => setContactForm({ ...contactForm, name: e.target.value })} required /></label>
                                    <label>Fonction<input value={contactForm.position} onChange={(e) => setContactForm({ ...contactForm, position: e.target.value })} /></label>
                                    <label>Email<input type="email" value={contactForm.email} onChange={(e) => setContactForm({ ...contactForm, email: e.target.value })} /></label>
                                    <label>Telephone<input value={contactForm.phone} onChange={(e) => setContactForm({ ...contactForm, phone: e.target.value })} /></label>
                                    <label className="span-2">
                                        <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                            <input type="checkbox" checked={contactForm.is_primary} onChange={(e) => setContactForm({ ...contactForm, is_primary: e.target.checked })} />
                                            Contact principal
                                        </span>
                                    </label>
                                    <div className="hr-inline-form-actions"><Button loading={busy}>Enregistrer</Button></div>
                                </form>
                            )}
                            {(partner.contacts || []).length === 0 ? (
                                <p className="muted">Aucun contact.</p>
                            ) : (
                                <ul>
                                    {(partner.contacts || []).map((c) => (
                                        <li key={c.id}>
                                            {c.name}{c.is_primary ? ' ★' : ''} · {c.position || '—'} · {c.email || c.phone || '—'}
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </section>

                        <section className="drawer-relation">
                            <div className="drawer-relation-head">
                                <h4>Accords / MoU</h4>
                                <span>{partner.agreements?.length || 0}</span>
                            </div>
                            {canCreate && (
                                <div style={{ marginBottom: 10 }}>
                                    <Button type="button" size="sm" variant={agreementOpen ? 'ghost' : 'primary'} onClick={() => setAgreementOpen((v) => !v)}>
                                        {agreementOpen ? 'Fermer' : 'Ajouter un accord'}
                                    </Button>
                                </div>
                            )}
                            {agreementOpen && (
                                <form className="hr-inline-form" onSubmit={submitAgreement}>
                                    <label className="span-2">Titre<input value={agreementForm.title} onChange={(e) => setAgreementForm({ ...agreementForm, title: e.target.value })} required /></label>
                                    <label>Type
                                        <select value={agreementForm.agreement_type} onChange={(e) => setAgreementForm({ ...agreementForm, agreement_type: e.target.value })}>
                                            {AGREEMENT_TYPES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                                        </select>
                                    </label>
                                    <label>Projet
                                        <select value={agreementForm.project_id} onChange={(e) => setAgreementForm({ ...agreementForm, project_id: e.target.value })}>
                                            <option value="">Aucun</option>
                                            {projects.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
                                        </select>
                                    </label>
                                    <label>Debut<input type="date" value={agreementForm.start_date} onChange={(e) => setAgreementForm({ ...agreementForm, start_date: e.target.value })} /></label>
                                    <label>Fin<input type="date" value={agreementForm.end_date} onChange={(e) => setAgreementForm({ ...agreementForm, end_date: e.target.value })} /></label>
                                    <label>Montant<input type="number" min="0" step="0.01" value={agreementForm.value_amount} onChange={(e) => setAgreementForm({ ...agreementForm, value_amount: e.target.value })} /></label>
                                    <label>Statut
                                        <select value={agreementForm.status} onChange={(e) => setAgreementForm({ ...agreementForm, status: e.target.value })}>
                                            <option value="draft">Brouillon</option>
                                            <option value="active">Actif</option>
                                            <option value="expired">Expire</option>
                                            <option value="closed">Clos</option>
                                        </select>
                                    </label>
                                    <label>Workflow
                                        <select value={agreementForm.workflow_status} onChange={(e) => setAgreementForm({ ...agreementForm, workflow_status: e.target.value })}>
                                            <option value="draft">Brouillon</option>
                                            <option value="submitted">Soumis</option>
                                            <option value="validated">Valide</option>
                                            <option value="approved">Approuve</option>
                                            <option value="rejected">Rejete</option>
                                        </select>
                                    </label>
                                    <div className="hr-inline-form-actions"><Button loading={busy}>Enregistrer</Button></div>
                                </form>
                            )}
                            {(partner.agreements || []).length === 0 ? (
                                <p className="muted">Aucun accord.</p>
                            ) : (
                                <ul>
                                    {(partner.agreements || []).map((a) => (
                                        <li key={a.id}>
                                            {a.code} · {a.title} · {a.status} · {formatDate(a.end_date)}
                                            {a.project?.title ? ` · ${a.project.title}` : ''}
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

export default function PartnershipsPage() {
    const { section = 'overview' } = useParams();
    const config = resolveResourceConfig('partnerships');
    const { auth } = useAuth();
    const toast = useToast();
    const navigate = useNavigate();

    const [overview, setOverview] = useState(null);
    const [locations, setLocations] = useState([]);
    const [projects, setProjects] = useState([]);
    const [partners, setPartners] = useState([]);
    const [contacts, setContacts] = useState([]);
    const [agreements, setAgreements] = useState([]);
    const [donors, setDonors] = useState([]);
    const [loading, setLoading] = useState(true);
    const [loadingList, setLoadingList] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState('');
    const [search, setSearch] = useState('');
    const [typeFilter, setTypeFilter] = useState('');
    const [statusFilter, setStatusFilter] = useState('');
    const [createMode, setCreateMode] = useState('partner');
    const [partnerForm, setPartnerForm] = useState(emptyPartnerForm);
    const [contactForm, setContactForm] = useState(emptyContactForm);
    const [agreementForm, setAgreementForm] = useState(emptyAgreementForm);
    const [donorForm, setDonorForm] = useState(emptyDonorForm);
    const [detail, setDetail] = useState(null);
    const [detailLoading, setDetailLoading] = useState(false);

    const canCreate = can(auth, 'partnerships', 'create');
    const canUpdate = can(auth, 'partnerships', 'update');
    const canDelete = can(auth, 'partnerships', 'delete');

    const availableSections = useMemo(() => {
        const list = ['overview', 'records', 'contacts', 'agreements', 'renewals', 'donors'];
        if (canCreate) list.push('create');
        if (can(auth, 'partnerships', 'export')) list.push('exports');
        return list;
    }, [auth, canCreate]);

    const loadOverview = useCallback(async () => {
        setLoading(true);
        setError('');
        try {
            const [summary, locationResponse] = await Promise.all([
                api('/v1/partnerships/summary'),
                api('/locations').catch(() => ({ locations: [] })),
            ]);
            setOverview(summary);
            setLocations(locationResponse.locations || []);
            setProjects(summary.projects || []);
            setDonors(summary.donors || []);
        } catch (requestError) {
            setError(validationSummary(requestError));
        } finally {
            setLoading(false);
        }
    }, []);

    const loadPartners = useCallback(async () => {
        setLoadingList(true);
        try {
            const params = new URLSearchParams({ per_page: '50' });
            if (search.trim()) params.set('search', search.trim());
            if (typeFilter) params.set('type', typeFilter);
            const response = await api(`/v1/partnerships/partners?${params}`);
            setPartners(response.partners || []);
        } catch (requestError) {
            toast.error(validationSummary(requestError));
            setPartners([]);
        } finally {
            setLoadingList(false);
        }
    }, [search, typeFilter, toast]);

    const loadContacts = useCallback(async () => {
        setLoadingList(true);
        try {
            const params = new URLSearchParams({ per_page: '50' });
            if (search.trim()) params.set('search', search.trim());
            const response = await api(`/v1/partnerships/contacts?${params}`);
            setContacts(response.contacts || []);
        } catch (requestError) {
            toast.error(validationSummary(requestError));
            setContacts([]);
        } finally {
            setLoadingList(false);
        }
    }, [search, toast]);

    const loadAgreements = useCallback(async (opts = {}) => {
        setLoadingList(true);
        try {
            const params = new URLSearchParams({ per_page: '50' });
            if (search.trim()) params.set('search', search.trim());
            if (statusFilter) params.set('status', statusFilter);
            if (opts.endingSoon || section === 'renewals') params.set('ending_soon', '1');
            const response = await api(`/v1/partnerships/agreements?${params}`);
            setAgreements(response.agreements || []);
        } catch (requestError) {
            toast.error(validationSummary(requestError));
            setAgreements([]);
        } finally {
            setLoadingList(false);
        }
    }, [search, statusFilter, section, toast]);

    const loadDonors = useCallback(async () => {
        setLoadingList(true);
        try {
            const params = new URLSearchParams({ per_page: '50' });
            if (search.trim()) params.set('search', search.trim());
            const response = await api(`/v1/partnerships/donors?${params}`);
            setDonors(response.donors || []);
        } catch (requestError) {
            toast.error(validationSummary(requestError));
            setDonors([]);
        } finally {
            setLoadingList(false);
        }
    }, [search, toast]);

    useEffect(() => { loadOverview(); }, [loadOverview]);
    useEffect(() => { setSearch(''); setTypeFilter(''); setStatusFilter(''); }, [section]);

    useEffect(() => {
        if (![...LIST_SECTIONS, 'create'].includes(section)) return undefined;
        const timer = setTimeout(() => {
            if (section === 'records' || section === 'exports' || section === 'create') loadPartners();
            if (section === 'contacts') loadContacts();
            if (section === 'agreements' || section === 'renewals') loadAgreements(section === 'renewals' ? { endingSoon: true } : {});
            if (section === 'donors') loadDonors();
        }, 250);
        return () => clearTimeout(timer);
    }, [section, search, typeFilter, statusFilter, loadPartners, loadContacts, loadAgreements, loadDonors]);

    if (!SECTIONS.includes(section) || !availableSections.includes(section)) {
        return <Navigate to="/modules/partnerships/overview" replace />;
    }

    const summary = overview?.summary || {};
    const statistics = overview?.statistics || {};

    async function openPartner(item) {
        setDetailLoading(true);
        setDetail(item);
        try {
            const response = await api(`/v1/partnerships/partners/${item.id}`);
            setDetail(response.partner || item);
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        } finally {
            setDetailLoading(false);
        }
    }

    async function savePartner(payload) {
        if (!detail?.id) return;
        setSubmitting(true);
        try {
            const response = await api(`/v1/partnerships/partners/${detail.id}`, { method: 'PUT', body: payload });
            setDetail(response.partner || { ...detail, ...payload });
            toast.success('Acteur mis a jour.');
            await loadOverview();
            if (['records', 'exports'].includes(section)) await loadPartners();
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        } finally {
            setSubmitting(false);
        }
    }

    async function addContact(payload) {
        if (!detail?.id) return;
        setSubmitting(true);
        try {
            await api(`/v1/partnerships/partners/${detail.id}/contacts`, { method: 'POST', body: payload });
            toast.success('Contact ajoute.');
            await openPartner(detail);
            await loadOverview();
            if (section === 'contacts') await loadContacts();
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        } finally {
            setSubmitting(false);
        }
    }

    async function addAgreement(payload) {
        setSubmitting(true);
        try {
            await api('/v1/partnerships/agreements', { method: 'POST', body: payload });
            toast.success('Accord ajoute.');
            if (detail?.id) await openPartner(detail);
            await loadOverview();
            if (['agreements', 'renewals'].includes(section)) await loadAgreements(section === 'renewals' ? { endingSoon: true } : {});
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        } finally {
            setSubmitting(false);
        }
    }

    async function deletePartner(item) {
        if (!canDelete) return;
        if (!window.confirm(`Supprimer « ${item.name} » ?`)) return;
        try {
            await api(`/v1/partnerships/partners/${item.id}`, { method: 'DELETE' });
            toast.success('Partenaire supprime.');
            if (detail?.id === item.id) setDetail(null);
            await loadOverview();
            await loadPartners();
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        }
    }

    async function deleteContact(item) {
        if (!canDelete) return;
        if (!window.confirm(`Supprimer le contact « ${item.name} » ?`)) return;
        try {
            await api(`/v1/partnerships/contacts/${item.id}`, { method: 'DELETE' });
            toast.success('Contact supprime.');
            await loadOverview();
            await loadContacts();
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        }
    }

    async function deleteAgreement(item) {
        if (!canDelete) return;
        if (!window.confirm(`Supprimer l'accord « ${item.title} » ?`)) return;
        try {
            await api(`/v1/partnerships/agreements/${item.id}`, { method: 'DELETE' });
            toast.success('Accord supprime.');
            await loadOverview();
            await loadAgreements(section === 'renewals' ? { endingSoon: true } : {});
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        }
    }

    async function updateAgreementStatus(item, status, workflow_status) {
        if (!canUpdate) return;
        setSubmitting(true);
        try {
            await api(`/v1/partnerships/agreements/${item.id}`, {
                method: 'PUT',
                body: {
                    partner_id: item.partner_id,
                    project_id: item.project_id || null,
                    code: item.code,
                    title: item.title,
                    agreement_type: item.agreement_type || null,
                    start_date: formatDate(item.start_date) === '—' ? null : formatDate(item.start_date),
                    end_date: formatDate(item.end_date) === '—' ? null : formatDate(item.end_date),
                    value_amount: Number(item.value_amount || 0),
                    currency: item.currency || 'USD',
                    status,
                    workflow_status: workflow_status || item.workflow_status,
                },
            });
            toast.success('Accord mis a jour.');
            await loadOverview();
            await loadAgreements(section === 'renewals' ? { endingSoon: true } : {});
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        } finally {
            setSubmitting(false);
        }
    }

    async function deleteDonor(item) {
        if (!canDelete) return;
        if (!window.confirm(`Supprimer le bailleur « ${item.name} » ?`)) return;
        try {
            await api(`/v1/partnerships/donors/${item.id}`, { method: 'DELETE' });
            toast.success('Bailleur supprime.');
            await loadOverview();
            await loadDonors();
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        }
    }

    async function submitPartner(event) {
        event.preventDefault();
        setSubmitting(true);
        try {
            await api('/v1/partnerships/partners', {
                method: 'POST',
                body: {
                    ...partnerForm,
                    contact_name: partnerForm.contact_name || null,
                    email: partnerForm.email || null,
                    phone: partnerForm.phone || null,
                    location_id: partnerForm.location_id || null,
                },
            });
            toast.success('Acteur cree.');
            setPartnerForm(emptyPartnerForm());
            await loadOverview();
            navigate('/modules/partnerships/records');
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        } finally {
            setSubmitting(false);
        }
    }

    async function submitContactCreate(event) {
        event.preventDefault();
        setSubmitting(true);
        try {
            await api(`/v1/partnerships/partners/${contactForm.partner_id}/contacts`, {
                method: 'POST',
                body: {
                    name: contactForm.name,
                    position: contactForm.position || null,
                    email: contactForm.email || null,
                    phone: contactForm.phone || null,
                    is_primary: Boolean(contactForm.is_primary),
                },
            });
            toast.success('Contact cree.');
            setContactForm(emptyContactForm());
            await loadOverview();
            navigate('/modules/partnerships/contacts');
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        } finally {
            setSubmitting(false);
        }
    }

    async function submitAgreementCreate(event) {
        event.preventDefault();
        setSubmitting(true);
        try {
            await api('/v1/partnerships/agreements', {
                method: 'POST',
                body: {
                    ...agreementForm,
                    project_id: agreementForm.project_id || null,
                    code: agreementForm.code || null,
                    start_date: agreementForm.start_date || null,
                    end_date: agreementForm.end_date || null,
                    value_amount: Number(agreementForm.value_amount || 0),
                },
            });
            toast.success('Accord cree.');
            setAgreementForm(emptyAgreementForm());
            await loadOverview();
            navigate('/modules/partnerships/agreements');
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        } finally {
            setSubmitting(false);
        }
    }

    async function submitDonor(event) {
        event.preventDefault();
        setSubmitting(true);
        try {
            await api('/v1/partnerships/donors', {
                method: 'POST',
                body: {
                    ...donorForm,
                    email: donorForm.email || null,
                    phone: donorForm.phone || null,
                    country: donorForm.country || null,
                    notes: donorForm.notes || null,
                },
            });
            toast.success('Bailleur cree.');
            setDonorForm(emptyDonorForm());
            await loadOverview();
            navigate('/modules/partnerships/donors');
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        } finally {
            setSubmitting(false);
        }
    }

    function openExport(format) {
        window.open(`/api/v1/exports/partnerships/${format}`, '_blank', 'noopener,noreferrer');
    }

    const createSubmit = {
        partner: submitPartner,
        contact: submitContactCreate,
        agreement: submitAgreementCreate,
        donor: submitDonor,
    }[createMode];

    return (
        <ResourceShell
            config={config}
            auth={auth}
            section={section}
            stats={summary}
            metaRight={(
                <>
                    <span className="role-chip">{summary.partners_total ?? 0} acteurs</span>
                    <small>{summary.ending_soon ?? 0} echeances</small>
                </>
            )}
        >
            {error && <p className="form-error" role="alert">{error}</p>}
            {(loading || loadingList) && <p className="loading">Chargement Partenariats...</p>}

            {!loading && section === 'overview' && (
                <>
                    <ResourceActionGrid
                        config={config}
                        auth={auth}
                        counts={{
                            records: summary.partners_total || 0,
                            contacts: summary.contacts_total || 0,
                            agreements: summary.agreements_total || 0,
                            active: summary.active_agreements || 0,
                            renewals: summary.ending_soon || 0,
                            donors: summary.donors_total || 0,
                        }}
                    />
                    <section className="hr-alert-grid" aria-label="Alertes partenariats">
                        <article>
                            <strong>{summary.partners_total ?? 0}</strong>
                            <span>Acteurs</span>
                        </article>
                        <article>
                            <strong>{summary.contacts_total ?? 0}</strong>
                            <span>Contacts</span>
                        </article>
                        <article className="tone-success">
                            <strong>{summary.active_agreements ?? 0}</strong>
                            <span>Accords actifs</span>
                        </article>
                        <article className={(summary.pending_agreements || 0) > 0 ? 'tone-warning' : undefined}>
                            <strong>{summary.pending_agreements ?? 0}</strong>
                            <span>En validation</span>
                        </article>
                        <article className={(summary.ending_soon || 0) > 0 ? 'tone-warning' : undefined}>
                            <strong>{summary.ending_soon ?? 0}</strong>
                            <span>Echeances 90j</span>
                        </article>
                        <article>
                            <strong>{formatNumber(summary.agreements_value_usd)}</strong>
                            <span>Valeur accords</span>
                        </article>
                    </section>

                    {Array.isArray(statistics.ending_soon) && statistics.ending_soon.length > 0 && (
                        <section className="admin-directory-card hr-overview-list">
                            <div className="admin-form-section-head">
                                <strong>Accords a renouveler</strong>
                                <small><Link to="/modules/partnerships/renewals">Ouvrir Echeances</Link></small>
                            </div>
                            <ul>
                                {statistics.ending_soon.slice(0, 8).map((item) => (
                                    <li key={item.id}>
                                        <strong>{item.code} · {item.title}</strong>
                                        <span>{item.partner?.name || '—'} · fin {formatDate(item.end_date)}</span>
                                    </li>
                                ))}
                            </ul>
                        </section>
                    )}

                    {Array.isArray(statistics.recent_partners) && statistics.recent_partners.length > 0 && (
                        <section className="admin-directory-card hr-overview-list">
                            <div className="admin-form-section-head">
                                <strong>Acteurs recents</strong>
                                <small><Link to="/modules/partnerships/records">Voir tous</Link></small>
                            </div>
                            <ul>
                                {statistics.recent_partners.slice(0, 8).map((item) => (
                                    <li key={item.id}>
                                        <button type="button" className="linkish" onClick={() => openPartner(item)}>{item.name}</button>
                                        <span>{typeLabel(item.type)} · {item.location?.name || '—'}</span>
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
                            <strong>{section === 'exports' ? 'Exports partenariats' : 'Acteurs diplomatiques & partenaires'}</strong>
                            <small>{partners.length} resultat(s)</small>
                        </div>
                        <div className="table-header-actions">
                            {section === 'exports' && can(auth, 'partnerships', 'export') && (
                                <>
                                    <button className="ghost-button button-sm" type="button" onClick={() => openExport('pdf')}>PDF</button>
                                    <button className="primary-button button-sm" type="button" onClick={() => openExport('excel')}>Excel</button>
                                </>
                            )}
                            {section === 'records' && canCreate && (
                                <Link className="primary-button button-sm" to="/modules/partnerships/create">Nouveau</Link>
                            )}
                        </div>
                    </div>
                    <div className="roles-toolbar" style={{ margin: 16, boxShadow: 'none' }}>
                        <div className="roles-search">
                            <label htmlFor="pt-search">Rechercher</label>
                            <input id="pt-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Nom, contact, email..." />
                        </div>
                        <div className="roles-search">
                            <label htmlFor="pt-type">Type</label>
                            <select id="pt-type" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
                                <option value="">Tous</option>
                                {PARTNER_TYPES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                            </select>
                        </div>
                    </div>
                    {partners.length === 0 ? (
                        <ResourceEmpty title="Aucun acteur" text="Enregistrez ONG, autorites, ambassades ou bailleurs." actionTo={canCreate ? '/modules/partnerships/create' : null} actionLabel="Creer" />
                    ) : (
                        <div className="admin-directory-list">
                            {partners.map((item) => (
                                <article className="admin-person-row resource-record-row has-actions" key={item.id}>
                                    <div className="admin-person-identity">
                                        <b className="tone-manager">PA</b>
                                        <div>
                                            <strong>{item.name}</strong>
                                            <small>{typeLabel(item.type)} · {item.location?.name || '—'}</small>
                                        </div>
                                    </div>
                                    <div className="admin-person-meta">
                                        <span>{item.contact_name || '—'}</span>
                                        <small>{item.email || item.phone || 'Sans contact'}</small>
                                    </div>
                                    <div className="admin-person-meta">
                                        <span>{item.contacts_count ?? 0} contacts</span>
                                        <small>{item.agreements_count ?? 0} accords</small>
                                    </div>
                                    <div className="table-actions registry-row-actions">
                                        <button type="button" className="ghost-button button-sm" onClick={() => openPartner(item)}>Voir</button>
                                        {canDelete && section === 'records' && (
                                            <button type="button" className="danger-button button-sm" onClick={() => deletePartner(item)}>Suppr.</button>
                                        )}
                                    </div>
                                </article>
                            ))}
                        </div>
                    )}
                </section>
            )}

            {!loading && !loadingList && section === 'contacts' && (
                <section className="admin-directory-card">
                    <div className="admin-directory-head">
                        <div>
                            <strong>Contacts protocolaires</strong>
                            <small>{contacts.length} resultat(s)</small>
                        </div>
                        <div className="table-header-actions">
                            {canCreate && (
                                <Button type="button" size="sm" onClick={() => { setCreateMode('contact'); navigate('/modules/partnerships/create'); }}>Nouveau contact</Button>
                            )}
                        </div>
                    </div>
                    <div className="roles-toolbar" style={{ margin: 16, boxShadow: 'none' }}>
                        <div className="roles-search">
                            <label htmlFor="ct-search">Rechercher</label>
                            <input id="ct-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Nom, fonction, email..." />
                        </div>
                    </div>
                    {contacts.length === 0 ? (
                        <ResourceEmpty title="Aucun contact" text="Ajoutez les interlocuteurs cles de chaque institution." actionTo={canCreate ? '/modules/partnerships/create' : null} actionLabel="Creer" />
                    ) : (
                        <div className="admin-directory-list">
                            {contacts.map((item) => (
                                <article className="admin-person-row resource-record-row has-actions" key={item.id}>
                                    <div className="admin-person-identity">
                                        <b className="tone-agent">CT</b>
                                        <div>
                                            <strong>{item.name}{item.is_primary ? ' ★' : ''}</strong>
                                            <small>{item.partner?.name || '—'} · {item.position || 'Sans fonction'}</small>
                                        </div>
                                    </div>
                                    <div className="admin-person-meta">
                                        <span>{item.email || '—'}</span>
                                        <small>{item.phone || '—'}</small>
                                    </div>
                                    <div className="table-actions registry-row-actions">
                                        {item.partner && (
                                            <button type="button" className="ghost-button button-sm" onClick={() => openPartner(item.partner)}>Acteur</button>
                                        )}
                                        {canDelete && (
                                            <button type="button" className="danger-button button-sm" onClick={() => deleteContact(item)}>Suppr.</button>
                                        )}
                                    </div>
                                </article>
                            ))}
                        </div>
                    )}
                </section>
            )}

            {!loading && !loadingList && (section === 'agreements' || section === 'renewals') && (
                <section className="admin-directory-card">
                    <div className="admin-directory-head">
                        <div>
                            <strong>{section === 'renewals' ? 'Echeances (90 jours)' : 'Accords & MoU'}</strong>
                            <small>{agreements.length} resultat(s)</small>
                        </div>
                        <div className="table-header-actions">
                            {canCreate && (
                                <Button type="button" size="sm" onClick={() => { setCreateMode('agreement'); navigate('/modules/partnerships/create'); }}>Nouvel accord</Button>
                            )}
                        </div>
                    </div>
                    <div className="roles-toolbar" style={{ margin: 16, boxShadow: 'none' }}>
                        <div className="roles-search">
                            <label htmlFor="ag-search">Rechercher</label>
                            <input id="ag-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Code, titre..." />
                        </div>
                        {section === 'agreements' && (
                            <div className="roles-search">
                                <label htmlFor="ag-status">Statut</label>
                                <select id="ag-status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                                    <option value="">Tous</option>
                                    <option value="draft">Brouillon</option>
                                    <option value="active">Actif</option>
                                    <option value="expired">Expire</option>
                                    <option value="closed">Clos</option>
                                </select>
                            </div>
                        )}
                    </div>
                    {agreements.length === 0 ? (
                        <ResourceEmpty
                            title={section === 'renewals' ? 'Aucune echeance' : 'Aucun accord'}
                            text={section === 'renewals' ? 'Aucun accord n expire dans les 90 jours.' : 'Creez un MoU ou accord-cadre.'}
                            actionTo={canCreate ? '/modules/partnerships/create' : null}
                            actionLabel="Creer"
                        />
                    ) : (
                        <div className="admin-directory-list">
                            {agreements.map((item) => (
                                <article className="admin-person-row resource-record-row has-actions" key={item.id}>
                                    <div className="admin-person-identity">
                                        <b className="tone-manager">AG</b>
                                        <div>
                                            <strong>{item.code} · {item.title}</strong>
                                            <small>{item.partner?.name || '—'} · {item.agreement_type || '—'}</small>
                                        </div>
                                    </div>
                                    <div className="admin-person-meta">
                                        <span>{formatDate(item.start_date)} → {formatDate(item.end_date)}</span>
                                        <small>{item.project?.title || 'Sans projet'}</small>
                                    </div>
                                    <div className="admin-person-meta">
                                        <span>{money(item.value_amount, item.currency)}</span>
                                        <small>{item.workflow_status}</small>
                                    </div>
                                    <div className="admin-person-status">
                                        <i className={`status-pill ${statusTone(item.status)}`}>{item.status}</i>
                                    </div>
                                    <div className="table-actions registry-row-actions">
                                        {item.partner && (
                                            <button type="button" className="ghost-button button-sm" onClick={() => openPartner(item.partner)}>Acteur</button>
                                        )}
                                        {canUpdate && item.workflow_status === 'submitted' && (
                                            <button type="button" className="primary-button button-sm" disabled={submitting} onClick={() => updateAgreementStatus(item, 'active', 'approved')}>Approuver</button>
                                        )}
                                        {canDelete && (
                                            <button type="button" className="danger-button button-sm" onClick={() => deleteAgreement(item)}>Suppr.</button>
                                        )}
                                    </div>
                                </article>
                            ))}
                        </div>
                    )}
                </section>
            )}

            {!loading && !loadingList && section === 'donors' && (
                <section className="admin-directory-card">
                    <div className="admin-directory-head">
                        <div>
                            <strong>Bailleurs</strong>
                            <small>{donors.length} resultat(s)</small>
                        </div>
                        <div className="table-header-actions">
                            {canCreate && (
                                <Button type="button" size="sm" onClick={() => { setCreateMode('donor'); navigate('/modules/partnerships/create'); }}>Nouveau bailleur</Button>
                            )}
                        </div>
                    </div>
                    <div className="roles-toolbar" style={{ margin: 16, boxShadow: 'none' }}>
                        <div className="roles-search">
                            <label htmlFor="dn-search">Rechercher</label>
                            <input id="dn-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Nom, pays, email..." />
                        </div>
                    </div>
                    {donors.length === 0 ? (
                        <ResourceEmpty title="Aucun bailleur" text="Enregistrez les bailleurs rattaches aux projets." actionTo={canCreate ? '/modules/partnerships/create' : null} actionLabel="Creer" />
                    ) : (
                        <div className="admin-directory-list">
                            {donors.map((item) => (
                                <article className="admin-person-row resource-record-row has-actions" key={item.id}>
                                    <div className="admin-person-identity">
                                        <b className="tone-agent">DN</b>
                                        <div>
                                            <strong>{item.name}</strong>
                                            <small>{item.type || '—'} · {item.country || '—'}</small>
                                        </div>
                                    </div>
                                    <div className="admin-person-meta">
                                        <span>{item.email || '—'}</span>
                                        <small>{item.phone || '—'}</small>
                                    </div>
                                    <div className="table-actions registry-row-actions">
                                        {canDelete && (
                                            <button type="button" className="danger-button button-sm" onClick={() => deleteDonor(item)}>Suppr.</button>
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
                        <button type="button" className={createMode === 'partner' ? 'active' : undefined} onClick={() => setCreateMode('partner')}>Acteur</button>
                        <button type="button" className={createMode === 'contact' ? 'active' : undefined} onClick={() => setCreateMode('contact')}>Contact</button>
                        <button type="button" className={createMode === 'agreement' ? 'active' : undefined} onClick={() => setCreateMode('agreement')}>Accord</button>
                        <button type="button" className={createMode === 'donor' ? 'active' : undefined} onClick={() => setCreateMode('donor')}>Bailleur</button>
                    </div>
                    <section className="admin-form-card">
                        <div className="admin-form-section">
                            <div className="admin-form-section-head">
                                <strong>
                                    {createMode === 'partner' && 'Nouvel acteur'}
                                    {createMode === 'contact' && 'Nouveau contact'}
                                    {createMode === 'agreement' && 'Nouvel accord'}
                                    {createMode === 'donor' && 'Nouveau bailleur'}
                                </strong>
                                <small>CRM diplomatique & partenariats.</small>
                            </div>
                            <div className="admin-form-grid">
                                {createMode === 'partner' && (
                                    <>
                                        <label className="span-2">Nom<input value={partnerForm.name} onChange={(e) => setPartnerForm({ ...partnerForm, name: e.target.value })} required /></label>
                                        <label>Type
                                            <select value={partnerForm.type} onChange={(e) => setPartnerForm({ ...partnerForm, type: e.target.value })}>
                                                {PARTNER_TYPES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                                            </select>
                                        </label>
                                        <label>Localisation
                                            <select value={partnerForm.location_id} onChange={(e) => setPartnerForm({ ...partnerForm, location_id: e.target.value })}>
                                                <option value="">—</option>
                                                {locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                                            </select>
                                        </label>
                                        <label>Contact<input value={partnerForm.contact_name} onChange={(e) => setPartnerForm({ ...partnerForm, contact_name: e.target.value })} /></label>
                                        <label>Email<input type="email" value={partnerForm.email} onChange={(e) => setPartnerForm({ ...partnerForm, email: e.target.value })} /></label>
                                        <label>Telephone<input value={partnerForm.phone} onChange={(e) => setPartnerForm({ ...partnerForm, phone: e.target.value })} /></label>
                                    </>
                                )}
                                {createMode === 'contact' && (
                                    <>
                                        <label className="span-2">Acteur
                                            <select value={contactForm.partner_id} onChange={(e) => setContactForm({ ...contactForm, partner_id: e.target.value })} required>
                                                <option value="">Selectionner</option>
                                                {partners.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                                            </select>
                                        </label>
                                        <label>Nom<input value={contactForm.name} onChange={(e) => setContactForm({ ...contactForm, name: e.target.value })} required /></label>
                                        <label>Fonction<input value={contactForm.position} onChange={(e) => setContactForm({ ...contactForm, position: e.target.value })} /></label>
                                        <label>Email<input type="email" value={contactForm.email} onChange={(e) => setContactForm({ ...contactForm, email: e.target.value })} /></label>
                                        <label>Telephone<input value={contactForm.phone} onChange={(e) => setContactForm({ ...contactForm, phone: e.target.value })} /></label>
                                        <label className="span-2">
                                            <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                                <input type="checkbox" checked={contactForm.is_primary} onChange={(e) => setContactForm({ ...contactForm, is_primary: e.target.checked })} />
                                                Contact principal
                                            </span>
                                        </label>
                                    </>
                                )}
                                {createMode === 'agreement' && (
                                    <>
                                        <label className="span-2">Acteur
                                            <select value={agreementForm.partner_id} onChange={(e) => setAgreementForm({ ...agreementForm, partner_id: e.target.value })} required>
                                                <option value="">Selectionner</option>
                                                {partners.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                                            </select>
                                        </label>
                                        <label className="span-2">Titre<input value={agreementForm.title} onChange={(e) => setAgreementForm({ ...agreementForm, title: e.target.value })} required /></label>
                                        <label>Type
                                            <select value={agreementForm.agreement_type} onChange={(e) => setAgreementForm({ ...agreementForm, agreement_type: e.target.value })}>
                                                {AGREEMENT_TYPES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                                            </select>
                                        </label>
                                        <label>Code<input value={agreementForm.code} onChange={(e) => setAgreementForm({ ...agreementForm, code: e.target.value })} placeholder="Auto si vide" /></label>
                                        <label>Projet
                                            <select value={agreementForm.project_id} onChange={(e) => setAgreementForm({ ...agreementForm, project_id: e.target.value })}>
                                                <option value="">Aucun</option>
                                                {projects.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
                                            </select>
                                        </label>
                                        <label>Debut<input type="date" value={agreementForm.start_date} onChange={(e) => setAgreementForm({ ...agreementForm, start_date: e.target.value })} /></label>
                                        <label>Fin<input type="date" value={agreementForm.end_date} onChange={(e) => setAgreementForm({ ...agreementForm, end_date: e.target.value })} /></label>
                                        <label>Montant<input type="number" min="0" step="0.01" value={agreementForm.value_amount} onChange={(e) => setAgreementForm({ ...agreementForm, value_amount: e.target.value })} /></label>
                                        <label>Devise
                                            <select value={agreementForm.currency} onChange={(e) => setAgreementForm({ ...agreementForm, currency: e.target.value })}>
                                                <option value="USD">USD</option>
                                                <option value="CDF">CDF</option>
                                            </select>
                                        </label>
                                        <label>Statut
                                            <select value={agreementForm.status} onChange={(e) => setAgreementForm({ ...agreementForm, status: e.target.value })}>
                                                <option value="draft">Brouillon</option>
                                                <option value="active">Actif</option>
                                                <option value="expired">Expire</option>
                                                <option value="closed">Clos</option>
                                            </select>
                                        </label>
                                        <label>Workflow
                                            <select value={agreementForm.workflow_status} onChange={(e) => setAgreementForm({ ...agreementForm, workflow_status: e.target.value })}>
                                                <option value="draft">Brouillon</option>
                                                <option value="submitted">Soumis</option>
                                                <option value="validated">Valide</option>
                                                <option value="approved">Approuve</option>
                                            </select>
                                        </label>
                                    </>
                                )}
                                {createMode === 'donor' && (
                                    <>
                                        <label className="span-2">Nom<input value={donorForm.name} onChange={(e) => setDonorForm({ ...donorForm, name: e.target.value })} required /></label>
                                        <label>Type<input value={donorForm.type} onChange={(e) => setDonorForm({ ...donorForm, type: e.target.value })} /></label>
                                        <label>Pays<input value={donorForm.country} onChange={(e) => setDonorForm({ ...donorForm, country: e.target.value })} /></label>
                                        <label>Email<input type="email" value={donorForm.email} onChange={(e) => setDonorForm({ ...donorForm, email: e.target.value })} /></label>
                                        <label>Telephone<input value={donorForm.phone} onChange={(e) => setDonorForm({ ...donorForm, phone: e.target.value })} /></label>
                                        <label className="span-2">Notes
                                            <textarea value={donorForm.notes} onChange={(e) => setDonorForm({ ...donorForm, notes: e.target.value })} rows={2} />
                                        </label>
                                    </>
                                )}
                            </div>
                        </div>
                    </section>
                    <div className="roles-savebar dirty">
                        <div>
                            <strong>Pret a enregistrer</strong>
                            <small>Partenariats · {createMode}</small>
                        </div>
                        <div className="roles-savebar-actions">
                            <Button type="button" variant="ghost" onClick={() => navigate('/modules/partnerships/records')} disabled={submitting}>Annuler</Button>
                            <Button loading={submitting}>Enregistrer</Button>
                        </div>
                    </div>
                </form>
            )}

            <PartnerDrawer
                open={Boolean(detail)}
                partner={detail}
                loading={detailLoading}
                projects={projects}
                locations={locations}
                canEdit={canUpdate}
                canCreate={canCreate}
                busy={submitting}
                onClose={() => setDetail(null)}
                onSave={savePartner}
                onAddContact={addContact}
                onAddAgreement={addAgreement}
            />
        </ResourceShell>
    );
}
