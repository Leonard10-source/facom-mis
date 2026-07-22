import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { api, validationSummary } from '../../api/client';
import { Button } from '../../components/ui/Button';
import { useToast } from '../../components/ui/ToastProvider';
import { useAuth } from '../../hooks/useAuth';
import { can } from '../../utils/permissions';
import { resolveResourceConfig } from './resourceConfigs';
import { ResourceActionGrid, ResourceEmpty, ResourceShell } from './ResourceShell';

const SECTIONS = ['overview', 'records', 'announcements', 'groups', 'acknowledgements', 'create', 'exports'];
const LIST_SECTIONS = ['records', 'announcements', 'groups', 'acknowledgements', 'exports'];

const GROUP_TYPES = [
    ['team', 'Equipe'],
    ['location', 'Bureau'],
    ['management', 'Direction'],
    ['project', 'Projet'],
    ['thematic', 'Thematique'],
    ['crisis', 'Crise'],
];

function formatDate(value) {
    if (!value) return '—';
    return String(value).slice(0, 16).replace('T', ' ');
}

function statusTone(value) {
    const text = String(value || '').toLowerCase();
    if (['acknowledged', 'published', 'sent', 'active'].some((t) => text.includes(t))) return 'success';
    if (['urgent', 'unread', 'archived'].some((t) => text.includes(t))) return 'danger';
    if (['draft', 'high', 'normal'].some((t) => text.includes(t))) return 'warning';
    return 'soft';
}

function emptyMessageForm() {
    return {
        subject: '',
        body: '',
        priority: 'normal',
        communication_group_id: '',
        recipient_user_id: '',
        recipient_role: '',
        location_id: '',
    };
}

function emptyAnnouncementForm() {
    return {
        title: '',
        content: '',
        audience: 'all',
        priority: 'normal',
        status: 'published',
        location_id: '',
    };
}

function emptyGroupForm() {
    return {
        name: '',
        group_type: 'team',
        description: '',
        location_id: '',
        is_active: true,
    };
}

function MessageDrawer({ open, message, loading, canAck, busy, currentUserId, onClose, onAcknowledge }) {
    if (!open) return null;
    const myRecipient = (message?.recipients || []).find((r) => r.user_id === currentUserId && r.status === 'unread');

    return (
        <div className="drawer-backdrop" onClick={onClose} role="presentation">
            <aside className="record-drawer record-drawer-wide" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
                <div className="drawer-header">
                    <div>
                        <p className="eyebrow">Message interne</p>
                        <h3>{loading ? 'Chargement...' : (message?.subject || 'Message')}</h3>
                        {message?.priority && <small className="drawer-subtitle">{message.priority}</small>}
                    </div>
                    <div className="drawer-header-actions">
                        {canAck && myRecipient && (
                            <Button type="button" size="sm" loading={busy} onClick={() => onAcknowledge(myRecipient)}>Accuser reception</Button>
                        )}
                        <Button type="button" variant="ghost" size="sm" onClick={onClose}>Fermer</Button>
                    </div>
                </div>
                {loading && <p className="loading">Chargement...</p>}
                {!loading && message && (
                    <div className="drawer-body">
                        <div className="drawer-grid">
                            <div><small>Expediteur</small><strong>{message.sender?.name || '—'}</strong></div>
                            <div><small>Groupe</small><strong>{message.group?.name || '—'}</strong></div>
                            <div><small>Localisation</small><strong>{message.location?.name || '—'}</strong></div>
                            <div><small>Envoi</small><strong>{formatDate(message.sent_at)}</strong></div>
                        </div>
                        <section className="drawer-relation">
                            <div className="drawer-relation-head"><h4>Contenu</h4></div>
                            <p style={{ whiteSpace: 'pre-wrap' }}>{message.body}</p>
                        </section>
                        <section className="drawer-relation">
                            <div className="drawer-relation-head">
                                <h4>Destinataires</h4>
                                <span>{message.recipients?.length || 0}</span>
                            </div>
                            {(message.recipients || []).length === 0 ? (
                                <p className="muted">Aucun destinataire.</p>
                            ) : (
                                <ul>
                                    {(message.recipients || []).map((r) => (
                                        <li key={r.id}>
                                            {r.user?.name || r.recipient_role || 'Destinataire'} · {r.status}
                                            {r.acknowledged_at ? ` · ${formatDate(r.acknowledged_at)}` : ''}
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

export default function CommunicationPage() {
    const { section = 'overview' } = useParams();
    const config = resolveResourceConfig('communication');
    const { auth } = useAuth();
    const toast = useToast();
    const navigate = useNavigate();

    const [overview, setOverview] = useState(null);
    const [locations, setLocations] = useState([]);
    const [groups, setGroups] = useState([]);
    const [users, setUsers] = useState([]);
    const [messages, setMessages] = useState([]);
    const [announcements, setAnnouncements] = useState([]);
    const [recipients, setRecipients] = useState([]);
    const [loading, setLoading] = useState(true);
    const [loadingList, setLoadingList] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState('');
    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState('');
    const [createMode, setCreateMode] = useState('message');
    const [messageForm, setMessageForm] = useState(emptyMessageForm);
    const [announcementForm, setAnnouncementForm] = useState(emptyAnnouncementForm);
    const [groupForm, setGroupForm] = useState(emptyGroupForm);
    const [detail, setDetail] = useState(null);
    const [detailLoading, setDetailLoading] = useState(false);

    const canCreate = can(auth, 'communication', 'create');
    const canUpdate = can(auth, 'communication', 'update');
    const canDelete = can(auth, 'communication', 'delete');
    const currentUserId = auth?.user?.id;

    const availableSections = useMemo(() => {
        const list = ['overview', 'records', 'announcements', 'groups', 'acknowledgements'];
        if (canCreate) list.push('create');
        if (can(auth, 'communication', 'export')) list.push('exports');
        return list;
    }, [auth, canCreate]);

    const loadOverview = useCallback(async () => {
        setLoading(true);
        setError('');
        try {
            const [summary, locationResponse] = await Promise.all([
                api('/v1/communication/summary'),
                api('/locations').catch(() => ({ locations: [] })),
            ]);
            setOverview(summary);
            setLocations(locationResponse.locations || []);
            setGroups(summary.groups || []);
            setUsers(summary.users || []);
        } catch (requestError) {
            setError(validationSummary(requestError));
        } finally {
            setLoading(false);
        }
    }, []);

    const loadMessages = useCallback(async () => {
        setLoadingList(true);
        try {
            const params = new URLSearchParams({ per_page: '50' });
            if (search.trim()) params.set('search', search.trim());
            if (statusFilter) params.set('priority', statusFilter);
            const response = await api(`/v1/communication/messages?${params}`);
            setMessages(response.messages || []);
        } catch (requestError) {
            toast.error(validationSummary(requestError));
            setMessages([]);
        } finally {
            setLoadingList(false);
        }
    }, [search, statusFilter, toast]);

    const loadAnnouncements = useCallback(async () => {
        setLoadingList(true);
        try {
            const params = new URLSearchParams({ per_page: '50' });
            if (search.trim()) params.set('search', search.trim());
            if (statusFilter) params.set('status', statusFilter);
            const response = await api(`/v1/communication/announcements?${params}`);
            setAnnouncements(response.announcements || []);
        } catch (requestError) {
            toast.error(validationSummary(requestError));
            setAnnouncements([]);
        } finally {
            setLoadingList(false);
        }
    }, [search, statusFilter, toast]);

    const loadGroups = useCallback(async () => {
        setLoadingList(true);
        try {
            const params = new URLSearchParams({ per_page: '50' });
            if (search.trim()) params.set('search', search.trim());
            const response = await api(`/v1/communication/groups?${params}`);
            setGroups(response.groups || []);
        } catch (requestError) {
            toast.error(validationSummary(requestError));
            setGroups([]);
        } finally {
            setLoadingList(false);
        }
    }, [search, toast]);

    const loadRecipients = useCallback(async () => {
        setLoadingList(true);
        try {
            const params = new URLSearchParams({ per_page: '50', status: statusFilter || 'unread' });
            if (search.trim()) params.set('search', search.trim());
            const response = await api(`/v1/communication/recipients?${params}`);
            setRecipients(response.recipients || []);
        } catch (requestError) {
            toast.error(validationSummary(requestError));
            setRecipients([]);
        } finally {
            setLoadingList(false);
        }
    }, [search, statusFilter, toast]);

    useEffect(() => { loadOverview(); }, [loadOverview]);
    useEffect(() => { setSearch(''); setStatusFilter(''); }, [section]);

    useEffect(() => {
        if (![...LIST_SECTIONS, 'create'].includes(section)) return undefined;
        const timer = setTimeout(() => {
            if (section === 'records' || section === 'exports') loadMessages();
            if (section === 'announcements') loadAnnouncements();
            if (section === 'groups' || section === 'create') loadGroups();
            if (section === 'acknowledgements') loadRecipients();
        }, 250);
        return () => clearTimeout(timer);
    }, [section, search, statusFilter, loadMessages, loadAnnouncements, loadGroups, loadRecipients]);

    if (!SECTIONS.includes(section) || !availableSections.includes(section)) {
        return <Navigate to="/modules/communication/overview" replace />;
    }

    const summary = overview?.summary || {};
    const statistics = overview?.statistics || {};
    const groupOptions = groups.length ? groups : (overview?.groups || []);

    async function openMessage(item) {
        setDetailLoading(true);
        setDetail(item);
        try {
            const response = await api(`/v1/communication/messages/${item.id}`);
            setDetail(response.message || item);
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        } finally {
            setDetailLoading(false);
        }
    }

    async function acknowledgeRecipient(recipient) {
        if (!canUpdate) return;
        setSubmitting(true);
        try {
            await api(`/v1/communication/recipients/${recipient.id}/acknowledge`, { method: 'POST', body: {} });
            toast.success('Reception accusee.');
            if (detail?.id) await openMessage(detail);
            await loadOverview();
            if (section === 'acknowledgements') await loadRecipients();
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        } finally {
            setSubmitting(false);
        }
    }

    async function acknowledgeAnnouncement(item) {
        if (!canUpdate) return;
        setSubmitting(true);
        try {
            await api(`/v1/communication/announcements/${item.id}/acknowledge`, { method: 'POST', body: {} });
            toast.success('Annonce accusee.');
            await loadOverview();
            if (section === 'announcements') await loadAnnouncements();
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        } finally {
            setSubmitting(false);
        }
    }

    async function publishAnnouncement(item) {
        if (!canUpdate) return;
        setSubmitting(true);
        try {
            await api(`/v1/communication/announcements/${item.id}`, {
                method: 'PUT',
                body: {
                    title: item.title,
                    content: item.content,
                    audience: item.audience,
                    priority: item.priority,
                    status: 'published',
                    location_id: item.location_id || null,
                },
            });
            toast.success('Annonce publiee.');
            await loadOverview();
            await loadAnnouncements();
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        } finally {
            setSubmitting(false);
        }
    }

    async function deleteMessage(item) {
        if (!canDelete) return;
        if (!window.confirm(`Supprimer le message « ${item.subject} » ?`)) return;
        try {
            await api(`/v1/communication/messages/${item.id}`, { method: 'DELETE' });
            toast.success('Message supprime.');
            if (detail?.id === item.id) setDetail(null);
            await loadOverview();
            await loadMessages();
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        }
    }

    async function deleteGroup(item) {
        if (!canDelete) return;
        if (!window.confirm(`Supprimer le groupe « ${item.name} » ?`)) return;
        try {
            await api(`/v1/communication/groups/${item.id}`, { method: 'DELETE' });
            toast.success('Groupe supprime.');
            await loadOverview();
            await loadGroups();
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        }
    }

    async function deleteAnnouncement(item) {
        if (!canDelete) return;
        if (!window.confirm(`Supprimer l'annonce « ${item.title} » ?`)) return;
        try {
            await api(`/v1/communication/announcements/${item.id}`, { method: 'DELETE' });
            toast.success('Annonce supprimee.');
            await loadOverview();
            await loadAnnouncements();
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        }
    }

    async function submitMessage(event) {
        event.preventDefault();
        setSubmitting(true);
        try {
            await api('/v1/communication/messages', {
                method: 'POST',
                body: {
                    ...messageForm,
                    communication_group_id: messageForm.communication_group_id || null,
                    recipient_user_id: messageForm.recipient_user_id || null,
                    recipient_role: messageForm.recipient_role || null,
                    location_id: messageForm.location_id || null,
                },
            });
            toast.success('Message envoye.');
            setMessageForm(emptyMessageForm());
            await loadOverview();
            navigate('/modules/communication/records');
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        } finally {
            setSubmitting(false);
        }
    }

    async function submitAnnouncement(event) {
        event.preventDefault();
        setSubmitting(true);
        try {
            await api('/v1/communication/announcements', {
                method: 'POST',
                body: {
                    ...announcementForm,
                    location_id: announcementForm.location_id || null,
                },
            });
            toast.success('Annonce creee.');
            setAnnouncementForm(emptyAnnouncementForm());
            await loadOverview();
            navigate('/modules/communication/announcements');
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        } finally {
            setSubmitting(false);
        }
    }

    async function submitGroup(event) {
        event.preventDefault();
        setSubmitting(true);
        try {
            await api('/v1/communication/groups', {
                method: 'POST',
                body: {
                    ...groupForm,
                    description: groupForm.description || null,
                    location_id: groupForm.location_id || null,
                    is_active: Boolean(groupForm.is_active),
                },
            });
            toast.success('Groupe cree.');
            setGroupForm(emptyGroupForm());
            await loadOverview();
            navigate('/modules/communication/groups');
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        } finally {
            setSubmitting(false);
        }
    }

    function openExport(format) {
        window.open(`/api/v1/exports/communication/${format}`, '_blank', 'noopener,noreferrer');
    }

    const createSubmit = {
        message: submitMessage,
        announcement: submitAnnouncement,
        group: submitGroup,
    }[createMode];

    return (
        <ResourceShell
            config={config}
            auth={auth}
            section={section}
            stats={summary}
            metaRight={(
                <>
                    <span className="role-chip">{summary.my_unread ?? 0} non lus</span>
                    <small>{summary.acknowledgement_rate ?? 0}% accuses</small>
                </>
            )}
        >
            {error && <p className="form-error" role="alert">{error}</p>}
            {(loading || loadingList) && <p className="loading">Chargement Communication...</p>}

            {!loading && section === 'overview' && (
                <>
                    <ResourceActionGrid
                        config={config}
                        auth={auth}
                        counts={{
                            records: summary.messages_sent || 0,
                            announcements: summary.published_announcements || 0,
                            groups: summary.active_groups || 0,
                            unread: summary.unread_messages || 0,
                            urgent: summary.urgent_messages || 0,
                            rate: summary.acknowledgement_rate || 0,
                        }}
                    />
                    <section className="hr-alert-grid" aria-label="Alertes communication">
                        <article>
                            <strong>{summary.messages_sent ?? 0}</strong>
                            <span>Messages</span>
                        </article>
                        <article className={(summary.unread_messages || 0) > 0 ? 'tone-warning' : undefined}>
                            <strong>{summary.unread_messages ?? 0}</strong>
                            <span>Non lus</span>
                        </article>
                        <article className={(summary.urgent_messages || 0) > 0 ? 'tone-danger' : undefined}>
                            <strong>{summary.urgent_messages ?? 0}</strong>
                            <span>Urgents</span>
                        </article>
                        <article className="tone-success">
                            <strong>{summary.acknowledgement_rate ?? 0}%</strong>
                            <span>Taux d'accuse</span>
                        </article>
                        <article>
                            <strong>{summary.published_announcements ?? 0}</strong>
                            <span>Annonces publiees</span>
                        </article>
                        <article>
                            <strong>{summary.active_groups ?? 0}</strong>
                            <span>Groupes actifs</span>
                        </article>
                    </section>

                    {Array.isArray(statistics.urgent_messages) && statistics.urgent_messages.length > 0 && (
                        <section className="admin-directory-card hr-overview-list">
                            <div className="admin-form-section-head">
                                <strong>Messages urgents</strong>
                                <small><Link to="/modules/communication/records">Ouvrir Messages</Link></small>
                            </div>
                            <ul>
                                {statistics.urgent_messages.slice(0, 8).map((item) => (
                                    <li key={item.id}>
                                        <button type="button" className="linkish" onClick={() => openMessage(item)}>{item.subject}</button>
                                        <span>{item.sender?.name || '—'} · {formatDate(item.sent_at)}</span>
                                    </li>
                                ))}
                            </ul>
                        </section>
                    )}

                    {Array.isArray(statistics.unread_recipients) && statistics.unread_recipients.length > 0 && (
                        <section className="admin-directory-card hr-overview-list">
                            <div className="admin-form-section-head">
                                <strong>Accuses en attente</strong>
                                <small><Link to="/modules/communication/acknowledgements">Voir tous</Link></small>
                            </div>
                            <ul>
                                {statistics.unread_recipients.slice(0, 8).map((item) => (
                                    <li key={item.id}>
                                        <strong>{item.message?.subject || 'Message'}</strong>
                                        <span>{item.user?.name || item.recipient_role || '—'} · non lu</span>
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
                            <strong>{section === 'exports' ? 'Exports communication' : 'Messages internes'}</strong>
                            <small>{messages.length} resultat(s)</small>
                        </div>
                        <div className="table-header-actions">
                            {section === 'exports' && can(auth, 'communication', 'export') && (
                                <>
                                    <button className="ghost-button button-sm" type="button" onClick={() => openExport('pdf')}>PDF</button>
                                    <button className="primary-button button-sm" type="button" onClick={() => openExport('excel')}>Excel</button>
                                </>
                            )}
                            {section === 'records' && canCreate && (
                                <Link className="primary-button button-sm" to="/modules/communication/create">Nouveau</Link>
                            )}
                        </div>
                    </div>
                    <div className="roles-toolbar" style={{ margin: 16, boxShadow: 'none' }}>
                        <div className="roles-search">
                            <label htmlFor="msg-search">Rechercher</label>
                            <input id="msg-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Sujet, contenu..." />
                        </div>
                        <div className="roles-search">
                            <label htmlFor="msg-priority">Priorite</label>
                            <select id="msg-priority" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                                <option value="">Toutes</option>
                                <option value="low">Basse</option>
                                <option value="normal">Normale</option>
                                <option value="high">Haute</option>
                                <option value="urgent">Urgente</option>
                            </select>
                        </div>
                    </div>
                    {messages.length === 0 ? (
                        <ResourceEmpty title="Aucun message" text="Envoyez un premier message interne." actionTo={canCreate ? '/modules/communication/create' : null} actionLabel="Creer" />
                    ) : (
                        <div className="admin-directory-list">
                            {messages.map((item) => (
                                <article className="admin-person-row resource-record-row has-actions" key={item.id}>
                                    <div className="admin-person-identity">
                                        <b className="tone-manager">MSG</b>
                                        <div>
                                            <strong>{item.subject}</strong>
                                            <small>{item.sender?.name || '—'} · {item.group?.name || 'Sans groupe'}</small>
                                        </div>
                                    </div>
                                    <div className="admin-person-meta">
                                        <span>{formatDate(item.sent_at)}</span>
                                        <small>{item.recipients_count ?? 0} destinataire(s)</small>
                                    </div>
                                    <div className="admin-person-status">
                                        <i className={`status-pill ${statusTone(item.priority)}`}>{item.priority}</i>
                                    </div>
                                    <div className="table-actions registry-row-actions">
                                        <button type="button" className="ghost-button button-sm" onClick={() => openMessage(item)}>Voir</button>
                                        {canDelete && section === 'records' && (
                                            <button type="button" className="danger-button button-sm" onClick={() => deleteMessage(item)}>Suppr.</button>
                                        )}
                                    </div>
                                </article>
                            ))}
                        </div>
                    )}
                </section>
            )}

            {!loading && !loadingList && section === 'announcements' && (
                <section className="admin-directory-card">
                    <div className="admin-directory-head">
                        <div>
                            <strong>Annonces internes</strong>
                            <small>{announcements.length} resultat(s)</small>
                        </div>
                        <div className="table-header-actions">
                            {canCreate && (
                                <Button type="button" size="sm" onClick={() => { setCreateMode('announcement'); navigate('/modules/communication/create'); }}>Nouvelle annonce</Button>
                            )}
                        </div>
                    </div>
                    <div className="roles-toolbar" style={{ margin: 16, boxShadow: 'none' }}>
                        <div className="roles-search">
                            <label htmlFor="an-search">Rechercher</label>
                            <input id="an-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Titre, contenu..." />
                        </div>
                        <div className="roles-search">
                            <label htmlFor="an-status">Statut</label>
                            <select id="an-status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                                <option value="">Tous</option>
                                <option value="draft">Brouillon</option>
                                <option value="published">Publiee</option>
                                <option value="archived">Archivee</option>
                            </select>
                        </div>
                    </div>
                    {announcements.length === 0 ? (
                        <ResourceEmpty title="Aucune annonce" text="Publiez une annonce pour les equipes." actionTo={canCreate ? '/modules/communication/create' : null} actionLabel="Creer" />
                    ) : (
                        <div className="admin-directory-list">
                            {announcements.map((item) => (
                                <article className="admin-person-row resource-record-row has-actions" key={item.id}>
                                    <div className="admin-person-identity">
                                        <b className="tone-agent">AN</b>
                                        <div>
                                            <strong>{item.title}</strong>
                                            <small>{item.publisher?.name || '—'} · audience {item.audience}</small>
                                        </div>
                                    </div>
                                    <div className="admin-person-meta">
                                        <span>{formatDate(item.published_at)}</span>
                                        <small>{item.reads_count ?? 0} accuse(s)</small>
                                    </div>
                                    <div className="admin-person-status">
                                        <i className={`status-pill ${statusTone(item.status)}`}>{item.status}</i>
                                    </div>
                                    <div className="table-actions registry-row-actions">
                                        {canUpdate && item.status === 'draft' && (
                                            <button type="button" className="primary-button button-sm" disabled={submitting} onClick={() => publishAnnouncement(item)}>Publier</button>
                                        )}
                                        {canUpdate && item.status === 'published' && (
                                            <button type="button" className="ghost-button button-sm" disabled={submitting} onClick={() => acknowledgeAnnouncement(item)}>Accuser</button>
                                        )}
                                        {canDelete && (
                                            <button type="button" className="danger-button button-sm" onClick={() => deleteAnnouncement(item)}>Suppr.</button>
                                        )}
                                    </div>
                                </article>
                            ))}
                        </div>
                    )}
                </section>
            )}

            {!loading && !loadingList && section === 'groups' && (
                <section className="admin-directory-card">
                    <div className="admin-directory-head">
                        <div>
                            <strong>Groupes de diffusion</strong>
                            <small>{groups.length} resultat(s)</small>
                        </div>
                        <div className="table-header-actions">
                            {canCreate && (
                                <Button type="button" size="sm" onClick={() => { setCreateMode('group'); navigate('/modules/communication/create'); }}>Nouveau groupe</Button>
                            )}
                        </div>
                    </div>
                    <div className="roles-toolbar" style={{ margin: 16, boxShadow: 'none' }}>
                        <div className="roles-search">
                            <label htmlFor="gr-search">Rechercher</label>
                            <input id="gr-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Nom, type..." />
                        </div>
                    </div>
                    {groups.length === 0 ? (
                        <ResourceEmpty title="Aucun groupe" text="Creez des listes equipe, bureau ou crise." actionTo={canCreate ? '/modules/communication/create' : null} actionLabel="Creer" />
                    ) : (
                        <div className="admin-directory-list">
                            {groups.map((item) => (
                                <article className="admin-person-row resource-record-row has-actions" key={item.id}>
                                    <div className="admin-person-identity">
                                        <b className="tone-manager">GR</b>
                                        <div>
                                            <strong>{item.name}</strong>
                                            <small>{GROUP_TYPES.find(([v]) => v === item.group_type)?.[1] || item.group_type} · {item.location?.name || '—'}</small>
                                        </div>
                                    </div>
                                    <div className="admin-person-meta">
                                        <span>{item.messages_count ?? 0} messages</span>
                                        <small>{item.is_active ? 'Actif' : 'Inactif'}</small>
                                    </div>
                                    <div className="admin-person-status">
                                        <i className={`status-pill ${item.is_active ? 'success' : 'soft'}`}>{item.is_active ? 'actif' : 'inactif'}</i>
                                    </div>
                                    <div className="table-actions registry-row-actions">
                                        {canDelete && (
                                            <button type="button" className="danger-button button-sm" onClick={() => deleteGroup(item)}>Suppr.</button>
                                        )}
                                    </div>
                                </article>
                            ))}
                        </div>
                    )}
                </section>
            )}

            {!loading && !loadingList && section === 'acknowledgements' && (
                <section className="admin-directory-card">
                    <div className="admin-directory-head">
                        <div>
                            <strong>Suivi des accusés</strong>
                            <small>{recipients.length} resultat(s)</small>
                        </div>
                    </div>
                    <div className="roles-toolbar" style={{ margin: 16, boxShadow: 'none' }}>
                        <div className="roles-search">
                            <label htmlFor="ack-search">Rechercher</label>
                            <input id="ack-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Role, statut..." />
                        </div>
                        <div className="roles-search">
                            <label htmlFor="ack-status">Statut</label>
                            <select id="ack-status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                                <option value="">Non lus</option>
                                <option value="unread">Non lus</option>
                                <option value="acknowledged">Accuses</option>
                            </select>
                        </div>
                    </div>
                    {recipients.length === 0 ? (
                        <ResourceEmpty title="Aucun destinataire" text="Les accusés apparaissent apres envoi de messages." actionTo="/modules/communication/records" actionLabel="Messages" />
                    ) : (
                        <div className="admin-directory-list">
                            {recipients.map((item) => (
                                <article className="admin-person-row resource-record-row has-actions" key={item.id}>
                                    <div className="admin-person-identity">
                                        <b className="tone-agent">ACK</b>
                                        <div>
                                            <strong>{item.message?.subject || 'Message'}</strong>
                                            <small>{item.user?.name || item.recipient_role || '—'} · {item.message?.sender?.name || '—'}</small>
                                        </div>
                                    </div>
                                    <div className="admin-person-meta">
                                        <span>{item.status}</span>
                                        <small>{item.acknowledged_at ? formatDate(item.acknowledged_at) : 'En attente'}</small>
                                    </div>
                                    <div className="admin-person-status">
                                        <i className={`status-pill ${statusTone(item.status)}`}>{item.status}</i>
                                    </div>
                                    <div className="table-actions registry-row-actions">
                                        {item.message && (
                                            <button type="button" className="ghost-button button-sm" onClick={() => openMessage(item.message)}>Message</button>
                                        )}
                                        {canUpdate && item.status === 'unread' && item.user_id === currentUserId && (
                                            <button type="button" className="primary-button button-sm" disabled={submitting} onClick={() => acknowledgeRecipient(item)}>Accuser</button>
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
                        <button type="button" className={createMode === 'message' ? 'active' : undefined} onClick={() => setCreateMode('message')}>Message</button>
                        <button type="button" className={createMode === 'announcement' ? 'active' : undefined} onClick={() => setCreateMode('announcement')}>Annonce</button>
                        <button type="button" className={createMode === 'group' ? 'active' : undefined} onClick={() => setCreateMode('group')}>Groupe</button>
                    </div>
                    <section className="admin-form-card">
                        <div className="admin-form-section">
                            <div className="admin-form-section-head">
                                <strong>
                                    {createMode === 'message' && 'Nouveau message'}
                                    {createMode === 'announcement' && 'Nouvelle annonce'}
                                    {createMode === 'group' && 'Nouveau groupe'}
                                </strong>
                                <small>Communication interne multi-bureaux.</small>
                            </div>
                            <div className="admin-form-grid">
                                {createMode === 'message' && (
                                    <>
                                        <label className="span-2">Sujet<input value={messageForm.subject} onChange={(e) => setMessageForm({ ...messageForm, subject: e.target.value })} required /></label>
                                        <label className="span-2">Message
                                            <textarea value={messageForm.body} onChange={(e) => setMessageForm({ ...messageForm, body: e.target.value })} rows={4} required />
                                        </label>
                                        <label>Priorite
                                            <select value={messageForm.priority} onChange={(e) => setMessageForm({ ...messageForm, priority: e.target.value })}>
                                                <option value="low">Basse</option>
                                                <option value="normal">Normale</option>
                                                <option value="high">Haute</option>
                                                <option value="urgent">Urgente</option>
                                            </select>
                                        </label>
                                        <label>Groupe
                                            <select value={messageForm.communication_group_id} onChange={(e) => setMessageForm({ ...messageForm, communication_group_id: e.target.value })}>
                                                <option value="">Aucun</option>
                                                {groupOptions.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
                                            </select>
                                        </label>
                                        <label>Destinataire
                                            <select value={messageForm.recipient_user_id} onChange={(e) => setMessageForm({ ...messageForm, recipient_user_id: e.target.value })}>
                                                <option value="">Moi-meme (defaut)</option>
                                                {users.map((u) => <option key={u.id} value={u.id}>{u.name} · {u.role}</option>)}
                                            </select>
                                        </label>
                                        <label>Role cible<input value={messageForm.recipient_role} onChange={(e) => setMessageForm({ ...messageForm, recipient_role: e.target.value })} placeholder="ex: Manager" /></label>
                                        <label>Localisation
                                            <select value={messageForm.location_id} onChange={(e) => setMessageForm({ ...messageForm, location_id: e.target.value })}>
                                                <option value="">—</option>
                                                {locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                                            </select>
                                        </label>
                                    </>
                                )}
                                {createMode === 'announcement' && (
                                    <>
                                        <label className="span-2">Titre<input value={announcementForm.title} onChange={(e) => setAnnouncementForm({ ...announcementForm, title: e.target.value })} required /></label>
                                        <label className="span-2">Contenu
                                            <textarea value={announcementForm.content} onChange={(e) => setAnnouncementForm({ ...announcementForm, content: e.target.value })} rows={4} required />
                                        </label>
                                        <label>Audience
                                            <select value={announcementForm.audience} onChange={(e) => setAnnouncementForm({ ...announcementForm, audience: e.target.value })}>
                                                <option value="all">Tous</option>
                                                <option value="management">Direction</option>
                                                <option value="field">Terrain</option>
                                                <option value="project">Projet</option>
                                                <option value="location">Bureau</option>
                                            </select>
                                        </label>
                                        <label>Priorite
                                            <select value={announcementForm.priority} onChange={(e) => setAnnouncementForm({ ...announcementForm, priority: e.target.value })}>
                                                <option value="low">Basse</option>
                                                <option value="normal">Normale</option>
                                                <option value="high">Haute</option>
                                                <option value="urgent">Urgente</option>
                                            </select>
                                        </label>
                                        <label>Statut
                                            <select value={announcementForm.status} onChange={(e) => setAnnouncementForm({ ...announcementForm, status: e.target.value })}>
                                                <option value="draft">Brouillon</option>
                                                <option value="published">Publiee</option>
                                            </select>
                                        </label>
                                        <label>Localisation
                                            <select value={announcementForm.location_id} onChange={(e) => setAnnouncementForm({ ...announcementForm, location_id: e.target.value })}>
                                                <option value="">—</option>
                                                {locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                                            </select>
                                        </label>
                                    </>
                                )}
                                {createMode === 'group' && (
                                    <>
                                        <label className="span-2">Nom<input value={groupForm.name} onChange={(e) => setGroupForm({ ...groupForm, name: e.target.value })} required /></label>
                                        <label>Type
                                            <select value={groupForm.group_type} onChange={(e) => setGroupForm({ ...groupForm, group_type: e.target.value })}>
                                                {GROUP_TYPES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                                            </select>
                                        </label>
                                        <label>Localisation
                                            <select value={groupForm.location_id} onChange={(e) => setGroupForm({ ...groupForm, location_id: e.target.value })}>
                                                <option value="">—</option>
                                                {locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                                            </select>
                                        </label>
                                        <label className="span-2">Description
                                            <textarea value={groupForm.description} onChange={(e) => setGroupForm({ ...groupForm, description: e.target.value })} rows={2} />
                                        </label>
                                    </>
                                )}
                            </div>
                        </div>
                    </section>
                    <div className="roles-savebar dirty">
                        <div>
                            <strong>Pret a enregistrer</strong>
                            <small>Communication · {createMode}</small>
                        </div>
                        <div className="roles-savebar-actions">
                            <Button type="button" variant="ghost" onClick={() => navigate('/modules/communication/records')} disabled={submitting}>Annuler</Button>
                            <Button loading={submitting}>Enregistrer</Button>
                        </div>
                    </div>
                </form>
            )}

            <MessageDrawer
                open={Boolean(detail)}
                message={detail}
                loading={detailLoading}
                canAck={canUpdate}
                busy={submitting}
                currentUserId={currentUserId}
                onClose={() => setDetail(null)}
                onAcknowledge={acknowledgeRecipient}
            />
        </ResourceShell>
    );
}
