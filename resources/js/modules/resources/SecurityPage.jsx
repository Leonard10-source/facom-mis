import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { api, validationSummary } from '../../api/client';
import { Button } from '../../components/ui/Button';
import { useToast } from '../../components/ui/ToastProvider';
import { useAuth } from '../../hooks/useAuth';
import { can } from '../../utils/permissions';
import { resolveResourceConfig } from './resourceConfigs';
import { ResourceActionGrid, ResourceEmpty, ResourceShell } from './ResourceShell';

const SECTIONS = ['overview', 'accounts', 'access-reviews', 'sessions', 'alerts', 'policy', 'login-logs', 'action-logs', 'incidents', 'create', 'exports'];
const LIST_SECTIONS = ['accounts', 'access-reviews', 'sessions', 'alerts', 'login-logs', 'action-logs', 'incidents', 'exports'];

function formatDate(value) {
    if (!value) return '—';
    return String(value).slice(0, 19).replace('T', ' ');
}

function statusTone(value) {
    const text = String(value || '').toLowerCase();
    if (['auth.login', 'security.user_unlock', 'closed', 'mitigated', 'active', 'confirmed', 'acknowledged'].some((t) => text.includes(t))) return 'success';
    if (['failed', 'blocked', 'auto_lock', 'user_lock', 'critical', 'open', 'revoked'].some((t) => text.includes(t))) return 'danger';
    if (['investigating', 'high', 'medium', 'pending', 'adjusted'].some((t) => text.includes(t))) return 'warning';
    return 'soft';
}

function emptyIncidentForm() {
    return {
        title: '',
        category: 'acces',
        severity: 'medium',
        status: 'open',
        description: '',
        mitigation: '',
        location_id: '',
    };
}

function emptyReviewForm() {
    return {
        user_id: '',
        decision: 'pending',
        notes: '',
    };
}

function emptyMfaSetup() {
    return {
        secret: '',
        otpauth_url: '',
        confirmCode: '',
        disableCode: '',
        disablePassword: '',
    };
}

export default function SecurityPage() {
    const { section = 'overview' } = useParams();
    const config = resolveResourceConfig('audit');
    const { auth, refresh } = useAuth();
    const toast = useToast();
    const navigate = useNavigate();

    const [overview, setOverview] = useState(null);
    const [locations, setLocations] = useState([]);
    const [accounts, setAccounts] = useState([]);
    const [reviews, setReviews] = useState([]);
    const [sessions, setSessions] = useState([]);
    const [alerts, setAlerts] = useState([]);
    const [loginLogs, setLoginLogs] = useState([]);
    const [actionLogs, setActionLogs] = useState([]);
    const [incidents, setIncidents] = useState([]);
    const [policyInfo, setPolicyInfo] = useState({ password_policy: null, mfa_policy: null });
    const [loading, setLoading] = useState(true);
    const [loadingList, setLoadingList] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState('');
    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState('');
    const [form, setForm] = useState(emptyIncidentForm);
    const [reviewForm, setReviewForm] = useState(emptyReviewForm);
    const [mfaSetup, setMfaSetup] = useState(emptyMfaSetup);
    const [reviewEdits, setReviewEdits] = useState({});

    const canCreate = can(auth, 'audit', 'create');
    const canUpdate = can(auth, 'audit', 'update');
    const canApprove = can(auth, 'audit', 'approve');
    const canExport = can(auth, 'audit', 'export');
    const currentUserId = auth?.user?.id;
    const mfaActive = Boolean(auth?.security?.mfa_active ?? auth?.user?.mfa_active);

    const availableSections = useMemo(() => {
        const list = ['overview', 'accounts', 'access-reviews', 'sessions', 'alerts', 'policy', 'login-logs', 'action-logs', 'incidents'];
        if (canCreate) list.push('create');
        if (canExport) list.push('exports');
        return list;
    }, [canCreate, canExport]);

    const loadOverview = useCallback(async () => {
        setLoading(true);
        setError('');
        try {
            const [summary, locationResponse] = await Promise.all([
                api('/v1/audit/summary'),
                api('/locations').catch(() => ({ locations: [] })),
            ]);
            setOverview(summary);
            setPolicyInfo({
                password_policy: summary.statistics?.password_policy || null,
                mfa_policy: summary.statistics?.mfa_policy || null,
            });
            setLocations(locationResponse.locations || []);
        } catch (requestError) {
            setError(validationSummary(requestError));
        } finally {
            setLoading(false);
        }
    }, []);

    const loadAccounts = useCallback(async () => {
        setLoadingList(true);
        try {
            const params = new URLSearchParams({ per_page: '50' });
            if (search.trim()) params.set('search', search.trim());
            if (statusFilter === 'locked') params.set('locked_only', '1');
            const response = await api(`/v1/audit/accounts?${params}`);
            setAccounts(response.users || []);
        } catch (requestError) {
            toast.error(validationSummary(requestError));
            setAccounts([]);
        } finally {
            setLoadingList(false);
        }
    }, [search, statusFilter, toast]);

    const loadReviews = useCallback(async () => {
        setLoadingList(true);
        try {
            const params = new URLSearchParams({ per_page: '50' });
            if (search.trim()) params.set('search', search.trim());
            if (statusFilter) params.set('decision', statusFilter);
            const response = await api(`/v1/audit/access-reviews?${params}`);
            setReviews(response.reviews || []);
        } catch (requestError) {
            toast.error(validationSummary(requestError));
            setReviews([]);
        } finally {
            setLoadingList(false);
        }
    }, [search, statusFilter, toast]);

    const loadSessions = useCallback(async () => {
        setLoadingList(true);
        try {
            const response = await api('/v1/audit/sessions');
            setSessions(response.sessions || []);
        } catch (requestError) {
            toast.error(validationSummary(requestError));
            setSessions([]);
        } finally {
            setLoadingList(false);
        }
    }, [toast]);

    const loadAlerts = useCallback(async () => {
        setLoadingList(true);
        try {
            const params = new URLSearchParams({ per_page: '50' });
            if (search.trim()) params.set('search', search.trim());
            if (statusFilter) params.set('status', statusFilter);
            const response = await api(`/v1/audit/alerts?${params}`);
            setAlerts(response.alerts || []);
        } catch (requestError) {
            toast.error(validationSummary(requestError));
            setAlerts([]);
        } finally {
            setLoadingList(false);
        }
    }, [search, statusFilter, toast]);

    const loadLoginLogs = useCallback(async () => {
        setLoadingList(true);
        try {
            const params = new URLSearchParams({ per_page: '50' });
            if (search.trim()) params.set('search', search.trim());
            if (statusFilter) params.set('action', statusFilter);
            const response = await api(`/v1/audit/login-logs?${params}`);
            setLoginLogs(response.logs || []);
        } catch (requestError) {
            toast.error(validationSummary(requestError));
            setLoginLogs([]);
        } finally {
            setLoadingList(false);
        }
    }, [search, statusFilter, toast]);

    const loadActionLogs = useCallback(async () => {
        setLoadingList(true);
        try {
            const params = new URLSearchParams({ per_page: '50' });
            if (search.trim()) params.set('search', search.trim());
            if (statusFilter) params.set('action', statusFilter);
            const response = await api(`/v1/audit/action-logs?${params}`);
            setActionLogs(response.logs || []);
        } catch (requestError) {
            toast.error(validationSummary(requestError));
            setActionLogs([]);
        } finally {
            setLoadingList(false);
        }
    }, [search, statusFilter, toast]);

    const loadIncidents = useCallback(async () => {
        setLoadingList(true);
        try {
            const params = new URLSearchParams({ per_page: '50' });
            if (search.trim()) params.set('search', search.trim());
            if (statusFilter) params.set('status', statusFilter);
            const response = await api(`/v1/audit/incidents?${params}`);
            setIncidents(response.incidents || []);
        } catch (requestError) {
            toast.error(validationSummary(requestError));
            setIncidents([]);
        } finally {
            setLoadingList(false);
        }
    }, [search, statusFilter, toast]);

    useEffect(() => { loadOverview(); }, [loadOverview]);
    useEffect(() => { setSearch(''); setStatusFilter(''); }, [section]);

    useEffect(() => {
        if (!LIST_SECTIONS.includes(section) && section !== 'create') return undefined;
        const timer = setTimeout(() => {
            if (section === 'accounts') loadAccounts();
            if (section === 'access-reviews') loadReviews();
            if (section === 'sessions') loadSessions();
            if (section === 'alerts') loadAlerts();
            if (section === 'login-logs' || section === 'exports') loadLoginLogs();
            if (section === 'action-logs') loadActionLogs();
            if (section === 'incidents') loadIncidents();
        }, 250);
        return () => clearTimeout(timer);
    }, [section, search, statusFilter, loadAccounts, loadReviews, loadSessions, loadAlerts, loadLoginLogs, loadActionLogs, loadIncidents]);

    useEffect(() => {
        if (section !== 'access-reviews' || accounts.length > 0 || !canApprove) return undefined;
        const timer = setTimeout(() => { loadAccounts(); }, 100);
        return () => clearTimeout(timer);
    }, [section, accounts.length, canApprove, loadAccounts]);

    if (!SECTIONS.includes(section) || !availableSections.includes(section)) {
        return <Navigate to="/modules/audit/overview" replace />;
    }

    const summary = overview?.summary || {};
    const statistics = overview?.statistics || {};
    const passwordPolicy = policyInfo.password_policy || statistics.password_policy || {};
    const mfaPolicy = policyInfo.mfa_policy || statistics.mfa_policy || {};

    const filteredSessions = sessions.filter((item) => {
        if (!search.trim()) return true;
        const needle = search.trim().toLowerCase();
        return [item.user?.name, item.user?.email, item.ip_address, item.user_agent]
            .some((value) => String(value || '').toLowerCase().includes(needle));
    });

    async function lockUser(user) {
        if (!canUpdate || user.id === currentUserId) return;
        const reason = window.prompt('Motif du verrouillage (optionnel) :', 'Verrouille par un administrateur.') || undefined;
        setSubmitting(true);
        try {
            await api(`/v1/audit/accounts/${user.id}/lock`, { method: 'POST', body: { reason } });
            toast.success('Compte verrouille.');
            await loadOverview();
            await loadAccounts();
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        } finally {
            setSubmitting(false);
        }
    }

    async function unlockUser(user) {
        if (!canUpdate) return;
        if (!window.confirm(`Deverrouiller « ${user.name} » ?`)) return;
        setSubmitting(true);
        try {
            await api(`/v1/audit/accounts/${user.id}/unlock`, { method: 'POST', body: {} });
            toast.success('Compte deverrouille.');
            await loadOverview();
            await loadAccounts();
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        } finally {
            setSubmitting(false);
        }
    }

    async function submitReview(event) {
        event.preventDefault();
        if (!canApprove) return;
        setSubmitting(true);
        try {
            await api('/v1/audit/access-reviews', {
                method: 'POST',
                body: {
                    user_id: Number(reviewForm.user_id),
                    decision: reviewForm.decision,
                    notes: reviewForm.notes || null,
                },
            });
            toast.success('Revue d\'acces enregistree.');
            setReviewForm(emptyReviewForm());
            await loadOverview();
            await loadReviews();
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        } finally {
            setSubmitting(false);
        }
    }

    async function updateReview(review) {
        if (!canApprove) return;
        const edit = reviewEdits[review.id] || { decision: review.decision, notes: review.notes || '' };
        setSubmitting(true);
        try {
            await api(`/v1/audit/access-reviews/${review.id}`, {
                method: 'PUT',
                body: {
                    decision: edit.decision,
                    notes: edit.notes || null,
                },
            });
            toast.success('Revue mise a jour.');
            await loadOverview();
            await loadReviews();
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        } finally {
            setSubmitting(false);
        }
    }

    async function revokeSession(session) {
        if (!canUpdate || session.is_current) return;
        if (!window.confirm('Revoquer cette session ?')) return;
        setSubmitting(true);
        try {
            await api(`/v1/audit/sessions/${session.id}`, { method: 'DELETE' });
            toast.success('Session revoquee.');
            await loadOverview();
            await loadSessions();
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        } finally {
            setSubmitting(false);
        }
    }

    async function revokeUserSessions(userId, userName) {
        if (!canUpdate) return;
        if (!window.confirm(`Revoquer toutes les sessions de « ${userName} » ?`)) return;
        setSubmitting(true);
        try {
            const response = await api(`/v1/audit/sessions/users/${userId}/revoke`, { method: 'POST', body: {} });
            toast.success(response.message || 'Sessions revoquees.');
            await loadOverview();
            await loadSessions();
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        } finally {
            setSubmitting(false);
        }
    }

    async function acknowledgeAlert(alert) {
        if (!canUpdate) return;
        setSubmitting(true);
        try {
            await api(`/v1/audit/alerts/${alert.id}/acknowledge`, { method: 'POST', body: {} });
            toast.success('Alerte acquittee.');
            await loadOverview();
            await loadAlerts();
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        } finally {
            setSubmitting(false);
        }
    }

    async function beginMfaSetup() {
        setSubmitting(true);
        try {
            const response = await api('/mfa/setup', { method: 'POST', body: {} });
            setMfaSetup((current) => ({
                ...current,
                secret: response.secret || '',
                otpauth_url: response.otpauth_url || '',
                confirmCode: '',
            }));
            toast.success('Scannez le secret TOTP puis confirmez.');
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        } finally {
            setSubmitting(false);
        }
    }

    async function confirmMfaSetup(event) {
        event.preventDefault();
        setSubmitting(true);
        try {
            await api('/mfa/confirm', { method: 'POST', body: { code: mfaSetup.confirmCode } });
            toast.success('MFA activee.');
            setMfaSetup(emptyMfaSetup());
            await refresh();
            await loadOverview();
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        } finally {
            setSubmitting(false);
        }
    }

    async function disableMfa(event) {
        event.preventDefault();
        setSubmitting(true);
        try {
            await api('/mfa/disable', {
                method: 'POST',
                body: { code: mfaSetup.disableCode, password: mfaSetup.disablePassword },
            });
            toast.success('MFA desactivee.');
            setMfaSetup(emptyMfaSetup());
            await refresh();
            await loadOverview();
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        } finally {
            setSubmitting(false);
        }
    }

    async function submitIncident(event) {
        event.preventDefault();
        setSubmitting(true);
        try {
            await api('/v1/audit/incidents', {
                method: 'POST',
                body: {
                    ...form,
                    category: form.category || null,
                    description: form.description || null,
                    mitigation: form.mitigation || null,
                    location_id: form.location_id || null,
                },
            });
            toast.success('Incident enregistre.');
            setForm(emptyIncidentForm());
            await loadOverview();
            navigate('/modules/audit/incidents');
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        } finally {
            setSubmitting(false);
        }
    }

    function openCsv(type) {
        window.open(`/api/v1/audit/exports/${type}`, '_blank', 'noopener,noreferrer');
    }

    return (
        <ResourceShell
            config={config}
            auth={auth}
            section={section}
            stats={summary}
            metaRight={(
                <>
                    <span className="role-chip">{summary.locked_accounts ?? 0} verrouilles</span>
                    <small>{summary.failed_logins_24h ?? 0} echecs / 24h</small>
                </>
            )}
        >
            {error && <p className="form-error" role="alert">{error}</p>}
            {(loading || loadingList) && <p className="loading">Chargement Securite...</p>}

            {!loading && section === 'overview' && (
                <>
                    <ResourceActionGrid
                        config={config}
                        auth={auth}
                        counts={{
                            accounts: summary.locked_accounts || 0,
                            reviews: summary.pending_reviews || 0,
                            sessions: summary.active_sessions || 0,
                            alerts: summary.open_alerts || 0,
                            noMfa: summary.admins_without_mfa || 0,
                            loginFails: summary.failed_logins_24h || 0,
                            actions: summary.sensitive_actions || 0,
                            incidents: summary.open_incidents || 0,
                            critical: summary.critical_incidents || 0,
                        }}
                    />
                    <section className="hr-alert-grid" aria-label="Alertes securite">
                        <article className={(summary.locked_accounts || 0) > 0 ? 'tone-warning' : undefined}>
                            <strong>{summary.locked_accounts ?? 0}</strong>
                            <span>Comptes verrouilles</span>
                        </article>
                        <article className={(summary.failed_logins_24h || 0) > 0 ? 'tone-danger' : undefined}>
                            <strong>{summary.failed_logins_24h ?? 0}</strong>
                            <span>Echecs connexion 24h</span>
                        </article>
                        <article className="tone-success">
                            <strong>{summary.successful_logins_24h ?? 0}</strong>
                            <span>Connexions 24h</span>
                        </article>
                        <article>
                            <strong>{summary.sensitive_actions ?? 0}</strong>
                            <span>Actions sensibles 7j</span>
                        </article>
                        <article className={(summary.open_incidents || 0) > 0 ? 'tone-warning' : undefined}>
                            <strong>{summary.open_incidents ?? 0}</strong>
                            <span>Incidents ouverts</span>
                        </article>
                        <article className={(summary.critical_incidents || 0) > 0 ? 'tone-danger' : undefined}>
                            <strong>{summary.critical_incidents ?? 0}</strong>
                            <span>Incidents critiques</span>
                        </article>
                        <article>
                            <strong>{summary.active_sessions ?? 0}</strong>
                            <span>Sessions actives</span>
                        </article>
                        <article className={(summary.pending_reviews || 0) > 0 ? 'tone-warning' : undefined}>
                            <strong>{summary.pending_reviews ?? 0}</strong>
                            <span>Revues en attente</span>
                        </article>
                        <article className={(summary.open_alerts || 0) > 0 ? 'tone-danger' : undefined}>
                            <strong>{summary.open_alerts ?? 0}</strong>
                            <span>Alertes ouvertes</span>
                        </article>
                        <article className={(summary.admins_without_mfa || 0) > 0 ? 'tone-warning' : undefined}>
                            <strong>{summary.admins_without_mfa ?? 0}</strong>
                            <span>Admins sans MFA</span>
                        </article>
                    </section>

                    {Array.isArray(statistics.locked_accounts) && statistics.locked_accounts.length > 0 && (
                        <section className="admin-directory-card hr-overview-list">
                            <div className="admin-form-section-head">
                                <strong>Comptes verrouilles</strong>
                                <small><Link to="/modules/audit/accounts">Gerer</Link></small>
                            </div>
                            <ul>
                                {statistics.locked_accounts.slice(0, 8).map((user) => (
                                    <li key={user.id}>
                                        <strong>{user.name}</strong>
                                        <span>{user.email} · {user.locked_reason || 'Verrouille'} · {formatDate(user.locked_at)}</span>
                                    </li>
                                ))}
                            </ul>
                        </section>
                    )}

                    {Array.isArray(statistics.recent_failed_logins) && statistics.recent_failed_logins.length > 0 && (
                        <section className="admin-directory-card hr-overview-list">
                            <div className="admin-form-section-head">
                                <strong>Echecs de connexion recents</strong>
                                <small><Link to="/modules/audit/login-logs">Voir les logs</Link></small>
                            </div>
                            <ul>
                                {statistics.recent_failed_logins.slice(0, 8).map((log) => (
                                    <li key={log.id}>
                                        <strong>{log.action}</strong>
                                        <span>{log.user?.email || log.metadata?.email || '—'} · {log.ip_address || '—'} · {formatDate(log.created_at)}</span>
                                    </li>
                                ))}
                            </ul>
                        </section>
                    )}
                </>
            )}

            {!loading && !loadingList && section === 'accounts' && (
                <section className="admin-directory-card">
                    <div className="admin-directory-head">
                        <div>
                            <strong>Comptes utilisateurs</strong>
                            <small>{accounts.length} resultat(s) — verrouillage securite</small>
                        </div>
                    </div>
                    <div className="roles-toolbar" style={{ margin: 16, boxShadow: 'none' }}>
                        <div className="roles-search">
                            <label htmlFor="acc-search">Rechercher</label>
                            <input id="acc-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Nom, email, role..." />
                        </div>
                        <div className="roles-search">
                            <label htmlFor="acc-filter">Filtre</label>
                            <select id="acc-filter" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                                <option value="">Tous</option>
                                <option value="locked">Verrouilles uniquement</option>
                            </select>
                        </div>
                    </div>
                    {accounts.length === 0 ? (
                        <ResourceEmpty title="Aucun compte" text="Aucun utilisateur ne correspond au filtre." />
                    ) : (
                        <div className="admin-directory-list">
                            {accounts.map((user) => {
                                const locked = Boolean(user.locked_at);
                                return (
                                    <article className="admin-person-row resource-record-row has-actions" key={user.id}>
                                        <div className="admin-person-identity">
                                            <b className="tone-manager">USR</b>
                                            <div>
                                                <strong>{user.name}</strong>
                                                <small>{user.email} · {user.role}</small>
                                            </div>
                                        </div>
                                        <div className="admin-person-meta">
                                            <span>{user.failed_login_attempts ?? 0} echec(s)</span>
                                            <small>{formatDate(user.last_login_at)}</small>
                                        </div>
                                        <div className="admin-person-meta">
                                            <span>{user.locked_reason || (user.is_active ? 'OK' : 'Inactif')}</span>
                                            <small>{user.location?.name || '—'}</small>
                                        </div>
                                        <div className="admin-person-status">
                                            <i className={`status-pill ${locked ? 'danger' : (user.is_active ? 'success' : 'soft')}`}>
                                                {locked ? 'Verrouille' : (user.is_active ? 'Actif' : 'Inactif')}
                                            </i>
                                        </div>
                                        <div className="table-actions registry-row-actions">
                                            {canUpdate && user.id !== currentUserId && (
                                                locked ? (
                                                    <button type="button" className="primary-button button-sm" disabled={submitting} onClick={() => unlockUser(user)}>Deverrouiller</button>
                                                ) : (
                                                    <button type="button" className="danger-button button-sm" disabled={submitting} onClick={() => lockUser(user)}>Verrouiller</button>
                                                )
                                            )}
                                        </div>
                                    </article>
                                );
                            })}
                        </div>
                    )}
                </section>
            )}

            {!loading && !loadingList && section === 'access-reviews' && (
                <>
                    {canApprove && (
                        <form className="admin-create-page" onSubmit={submitReview} style={{ marginBottom: 16 }}>
                            <section className="admin-form-card">
                                <div className="admin-form-section">
                                    <div className="admin-form-section-head">
                                        <strong>Nouvelle revue d&apos;acces</strong>
                                        <small>Valider ou revoquer les droits d&apos;un utilisateur.</small>
                                    </div>
                                    <div className="admin-form-grid">
                                        <label>Utilisateur
                                            <select value={reviewForm.user_id} onChange={(e) => setReviewForm({ ...reviewForm, user_id: e.target.value })} required>
                                                <option value="">—</option>
                                                {accounts.map((user) => (
                                                    <option key={user.id} value={user.id}>{user.name} · {user.email}</option>
                                                ))}
                                            </select>
                                        </label>
                                        <label>Decision
                                            <select value={reviewForm.decision} onChange={(e) => setReviewForm({ ...reviewForm, decision: e.target.value })}>
                                                <option value="pending">En attente</option>
                                                <option value="confirmed">Confirme</option>
                                                <option value="revoked">Revoque</option>
                                                <option value="adjusted">Ajuste</option>
                                            </select>
                                        </label>
                                        <label className="span-2">Notes
                                            <textarea value={reviewForm.notes} onChange={(e) => setReviewForm({ ...reviewForm, notes: e.target.value })} rows={2} />
                                        </label>
                                    </div>
                                    <div className="roles-savebar dirty" style={{ marginTop: 16 }}>
                                        <div>
                                            <strong>Enregistrer la revue</strong>
                                            <small>Approbation requise</small>
                                        </div>
                                        <div className="roles-savebar-actions">
                                            <Button loading={submitting}>Creer</Button>
                                        </div>
                                    </div>
                                </div>
                            </section>
                        </form>
                    )}
                    <section className="admin-directory-card">
                        <div className="admin-directory-head">
                            <div>
                                <strong>Revues d&apos;acces</strong>
                                <small>{reviews.length} resultat(s)</small>
                            </div>
                        </div>
                        <div className="roles-toolbar" style={{ margin: 16, boxShadow: 'none' }}>
                            <div className="roles-search">
                                <label htmlFor="rev-search">Rechercher</label>
                                <input id="rev-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Notes, decision..." />
                            </div>
                            <div className="roles-search">
                                <label htmlFor="rev-filter">Decision</label>
                                <select id="rev-filter" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                                    <option value="">Toutes</option>
                                    <option value="pending">En attente</option>
                                    <option value="confirmed">Confirme</option>
                                    <option value="revoked">Revoque</option>
                                    <option value="adjusted">Ajuste</option>
                                </select>
                            </div>
                        </div>
                        {reviews.length === 0 ? (
                            <ResourceEmpty title="Aucune revue" text="Les revues d'acces apparaitront ici." />
                        ) : (
                            <div className="admin-directory-list">
                                {reviews.map((review) => {
                                    const edit = reviewEdits[review.id] || { decision: review.decision, notes: review.notes || '' };
                                    return (
                                        <article className="admin-person-row resource-record-row has-actions" key={review.id}>
                                            <div className="admin-person-identity">
                                                <b className="tone-manager">RV</b>
                                                <div>
                                                    <strong>{review.user?.name || 'Utilisateur'}</strong>
                                                    <small>{review.user?.email || '—'} · {review.reviewer?.name || '—'}</small>
                                                </div>
                                            </div>
                                            <div className="admin-person-meta">
                                                <span>{formatDate(review.reviewed_at || review.created_at)}</span>
                                                <small>{review.notes || '—'}</small>
                                            </div>
                                            <div className="admin-person-status">
                                                <i className={`status-pill ${statusTone(review.decision)}`}>{review.decision}</i>
                                            </div>
                                            {canApprove && (
                                                <div className="table-actions registry-row-actions">
                                                    <select
                                                        value={edit.decision}
                                                        onChange={(e) => setReviewEdits({ ...reviewEdits, [review.id]: { ...edit, decision: e.target.value } })}
                                                    >
                                                        <option value="pending">En attente</option>
                                                        <option value="confirmed">Confirme</option>
                                                        <option value="revoked">Revoque</option>
                                                        <option value="adjusted">Ajuste</option>
                                                    </select>
                                                    <button type="button" className="primary-button button-sm" disabled={submitting} onClick={() => updateReview(review)}>Mettre a jour</button>
                                                </div>
                                            )}
                                        </article>
                                    );
                                })}
                            </div>
                        )}
                    </section>
                </>
            )}

            {!loading && !loadingList && section === 'sessions' && (
                <section className="admin-directory-card">
                    <div className="admin-directory-head">
                        <div>
                            <strong>Sessions actives</strong>
                            <small>{filteredSessions.length} resultat(s)</small>
                        </div>
                    </div>
                    <div className="roles-toolbar" style={{ margin: 16, boxShadow: 'none' }}>
                        <div className="roles-search">
                            <label htmlFor="sess-search">Rechercher</label>
                            <input id="sess-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Utilisateur, IP, navigateur..." />
                        </div>
                    </div>
                    {filteredSessions.length === 0 ? (
                        <ResourceEmpty title="Aucune session" text="Aucune session utilisateur active." />
                    ) : (
                        <div className="admin-directory-list">
                            {filteredSessions.map((session) => (
                                <article className="admin-person-row resource-record-row has-actions" key={session.id}>
                                    <div className="admin-person-identity">
                                        <b className="tone-agent">SS</b>
                                        <div>
                                            <strong>{session.user?.name || 'Utilisateur'}</strong>
                                            <small>{session.user?.email || '—'} · {session.ip_address || '—'}</small>
                                        </div>
                                    </div>
                                    <div className="admin-person-meta">
                                        <span>{formatDate(session.last_activity)}</span>
                                        <small>{String(session.user_agent || '—').slice(0, 60)}</small>
                                    </div>
                                    <div className="admin-person-status">
                                        <i className={`status-pill ${session.is_current ? 'success' : 'soft'}`}>
                                            {session.is_current ? 'Courante' : 'Active'}
                                        </i>
                                    </div>
                                    <div className="table-actions registry-row-actions">
                                        {canUpdate && !session.is_current && (
                                            <>
                                                <button type="button" className="danger-button button-sm" disabled={submitting} onClick={() => revokeSession(session)}>Revoquer</button>
                                                {session.user_id && (
                                                    <button type="button" className="ghost-button button-sm" disabled={submitting} onClick={() => revokeUserSessions(session.user_id, session.user?.name || 'utilisateur')}>Toutes</button>
                                                )}
                                            </>
                                        )}
                                    </div>
                                </article>
                            ))}
                        </div>
                    )}
                </section>
            )}

            {!loading && !loadingList && section === 'alerts' && (
                <section className="admin-directory-card">
                    <div className="admin-directory-head">
                        <div>
                            <strong>Alertes securite</strong>
                            <small>{alerts.length} resultat(s)</small>
                        </div>
                    </div>
                    <div className="roles-toolbar" style={{ margin: 16, boxShadow: 'none' }}>
                        <div className="roles-search">
                            <label htmlFor="alert-search">Rechercher</label>
                            <input id="alert-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Titre, message..." />
                        </div>
                        <div className="roles-search">
                            <label htmlFor="alert-filter">Statut</label>
                            <select id="alert-filter" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                                <option value="">Tous</option>
                                <option value="open">Ouvert</option>
                                <option value="acknowledged">Acquitte</option>
                                <option value="resolved">Resolu</option>
                            </select>
                        </div>
                    </div>
                    {alerts.length === 0 ? (
                        <ResourceEmpty title="Aucune alerte" text="Les alertes critiques apparaitront ici." />
                    ) : (
                        <div className="admin-directory-list">
                            {alerts.map((alert) => (
                                <article className="admin-person-row resource-record-row has-actions" key={alert.id}>
                                    <div className="admin-person-identity">
                                        <b className="tone-agent">AL</b>
                                        <div>
                                            <strong>{alert.title}</strong>
                                            <small>{alert.message || '—'} · {alert.location?.name || '—'}</small>
                                        </div>
                                    </div>
                                    <div className="admin-person-meta">
                                        <span>{alert.severity}</span>
                                        <small>{formatDate(alert.created_at)}</small>
                                    </div>
                                    <div className="admin-person-status">
                                        <i className={`status-pill ${statusTone(alert.status)}`}>{alert.status}</i>
                                    </div>
                                    <div className="table-actions registry-row-actions">
                                        {canUpdate && alert.status === 'open' && (
                                            <button type="button" className="primary-button button-sm" disabled={submitting} onClick={() => acknowledgeAlert(alert)}>Acquitter</button>
                                        )}
                                    </div>
                                </article>
                            ))}
                        </div>
                    )}
                </section>
            )}

            {!loading && section === 'policy' && (
                <>
                    <section className="admin-directory-card hr-overview-list">
                        <div className="admin-form-section-head">
                            <strong>Politique mot de passe</strong>
                            <small>Regles appliquees au systeme</small>
                        </div>
                        <ul>
                            <li>
                                <strong>Longueur minimale</strong>
                                <span>{passwordPolicy.min ?? '—'} caracteres</span>
                            </li>
                            <li>
                                <strong>Exigences</strong>
                                <span>
                                    {passwordPolicy.require_mixed_case ? 'Maj/min · ' : ''}
                                    {passwordPolicy.require_numbers ? 'Chiffres · ' : ''}
                                    {passwordPolicy.require_symbols ? 'Symboles · ' : ''}
                                    Rotation {passwordPolicy.max_age_days ?? '—'} jours
                                </span>
                            </li>
                            {passwordPolicy.description && (
                                <li>
                                    <strong>Resume</strong>
                                    <span>{passwordPolicy.description}</span>
                                </li>
                            )}
                        </ul>
                    </section>

                    <section className="admin-directory-card hr-overview-list" style={{ marginTop: 16 }}>
                        <div className="admin-form-section-head">
                            <strong>Politique MFA</strong>
                            <small>Roles concernes et emetteur TOTP</small>
                        </div>
                        <ul>
                            <li>
                                <strong>Roles obligatoires</strong>
                                <span>{Array.isArray(mfaPolicy.required_roles) && mfaPolicy.required_roles.length > 0 ? mfaPolicy.required_roles.join(', ') : '—'}</span>
                            </li>
                            <li>
                                <strong>Emetteur</strong>
                                <span>{mfaPolicy.issuer || '—'}</span>
                            </li>
                            <li>
                                <strong>Admins sans MFA</strong>
                                <span>{summary.admins_without_mfa ?? 0}</span>
                            </li>
                        </ul>
                    </section>

                    <section className="admin-directory-card" style={{ marginTop: 16 }}>
                        <div className="admin-directory-head">
                            <div>
                                <strong>MFA — compte courant</strong>
                                <small>{auth.user?.email || '—'}</small>
                            </div>
                            <div className="admin-person-status">
                                <i className={`status-pill ${mfaActive ? 'success' : 'warning'}`}>
                                    {mfaActive ? 'Activee' : 'Inactive'}
                                </i>
                            </div>
                        </div>
                        <div style={{ padding: 16 }}>
                            {!mfaActive && !mfaSetup.secret && (
                                <button type="button" className="primary-button button-sm" disabled={submitting} onClick={beginMfaSetup}>
                                    Activer MFA
                                </button>
                            )}
                            {!mfaActive && mfaSetup.secret && (
                                <form onSubmit={confirmMfaSetup}>
                                    <p><strong>Secret TOTP :</strong> <code>{mfaSetup.secret}</code></p>
                                    {mfaSetup.otpauth_url && (
                                        <p><small><a href={mfaSetup.otpauth_url} target="_blank" rel="noreferrer">Lien otpauth</a></small></p>
                                    )}
                                    <label style={{ display: 'block', marginTop: 12 }}>
                                        Code de confirmation
                                        <input value={mfaSetup.confirmCode} onChange={(e) => setMfaSetup({ ...mfaSetup, confirmCode: e.target.value })} required />
                                    </label>
                                    <div className="roles-savebar-actions" style={{ marginTop: 12 }}>
                                        <Button loading={submitting}>Confirmer MFA</Button>
                                    </div>
                                </form>
                            )}
                            {mfaActive && (
                                <form onSubmit={disableMfa}>
                                    <label style={{ display: 'block' }}>
                                        Code MFA
                                        <input value={mfaSetup.disableCode} onChange={(e) => setMfaSetup({ ...mfaSetup, disableCode: e.target.value })} required />
                                    </label>
                                    <label style={{ display: 'block', marginTop: 12 }}>
                                        Mot de passe
                                        <input type="password" value={mfaSetup.disablePassword} onChange={(e) => setMfaSetup({ ...mfaSetup, disablePassword: e.target.value })} required />
                                    </label>
                                    <div className="roles-savebar-actions" style={{ marginTop: 12 }}>
                                        <Button variant="ghost" loading={submitting}>Desactiver MFA</Button>
                                    </div>
                                </form>
                            )}
                        </div>
                    </section>
                </>
            )}

            {!loading && !loadingList && (section === 'login-logs' || section === 'exports') && (
                <section className="admin-directory-card">
                    <div className="admin-directory-head">
                        <div>
                            <strong>{section === 'exports' ? 'Exports securite' : 'Logs de connexion'}</strong>
                            <small>{loginLogs.length} resultat(s)</small>
                        </div>
                        <div className="table-header-actions">
                            {canExport && (
                                <>
                                    <button className="ghost-button button-sm" type="button" onClick={() => openCsv('login-logs')}>CSV connexions</button>
                                    <button className="ghost-button button-sm" type="button" onClick={() => openCsv('action-logs')}>CSV actions</button>
                                    <button className="primary-button button-sm" type="button" onClick={() => openCsv('accounts')}>CSV comptes</button>
                                </>
                            )}
                        </div>
                    </div>
                    {section === 'login-logs' && (
                        <div className="roles-toolbar" style={{ margin: 16, boxShadow: 'none' }}>
                            <div className="roles-search">
                                <label htmlFor="ll-search">Rechercher</label>
                                <input id="ll-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Action, IP..." />
                            </div>
                            <div className="roles-search">
                                <label htmlFor="ll-action">Action</label>
                                <select id="ll-action" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                                    <option value="">Toutes</option>
                                    <option value="auth.login">Connexion</option>
                                    <option value="auth.logout">Deconnexion</option>
                                    <option value="auth.login_failed">Echec</option>
                                    <option value="auth.login_blocked">Bloquee</option>
                                    <option value="security.auto_lock">Auto-verrouillage</option>
                                    <option value="security.user_lock">Verrouillage admin</option>
                                    <option value="security.user_unlock">Deverrouillage</option>
                                </select>
                            </div>
                        </div>
                    )}
                    {loginLogs.length === 0 ? (
                        <ResourceEmpty title="Aucun log de connexion" text="Les tentatives apparaitront ici." />
                    ) : (
                        <div className="admin-directory-list">
                            {loginLogs.map((log) => (
                                <article className="admin-person-row resource-record-row" key={log.id}>
                                    <div className="admin-person-identity">
                                        <b className="tone-agent">LOG</b>
                                        <div>
                                            <strong>{log.action}</strong>
                                            <small>{log.user?.name || log.metadata?.email || 'Anonyme'} · {log.ip_address || '—'}</small>
                                        </div>
                                    </div>
                                    <div className="admin-person-meta">
                                        <span>{formatDate(log.created_at)}</span>
                                        <small>{log.location?.name || '—'}</small>
                                    </div>
                                    <div className="admin-person-status">
                                        <i className={`status-pill ${statusTone(log.action)}`}>{log.action.split('.').pop()}</i>
                                    </div>
                                </article>
                            ))}
                        </div>
                    )}
                </section>
            )}

            {!loading && !loadingList && section === 'action-logs' && (
                <section className="admin-directory-card">
                    <div className="admin-directory-head">
                        <div>
                            <strong>Journal d'actions</strong>
                            <small>{actionLogs.length} resultat(s) — tracabilite utilisateurs</small>
                        </div>
                        <div className="table-header-actions">
                            {canExport && (
                                <button className="primary-button button-sm" type="button" onClick={() => openCsv('action-logs')}>Exporter CSV</button>
                            )}
                        </div>
                    </div>
                    <div className="roles-toolbar" style={{ margin: 16, boxShadow: 'none' }}>
                        <div className="roles-search">
                            <label htmlFor="al-search">Rechercher</label>
                            <input id="al-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Action, IP..." />
                        </div>
                        <div className="roles-search">
                            <label htmlFor="al-action">Filtre action</label>
                            <input id="al-action" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} placeholder="ex: user., beneficiary." />
                        </div>
                    </div>
                    {actionLogs.length === 0 ? (
                        <ResourceEmpty title="Aucune action" text="Le journal se remplit au fil de l'usage." />
                    ) : (
                        <div className="admin-directory-list">
                            {actionLogs.map((log) => (
                                <article className="admin-person-row resource-record-row" key={log.id}>
                                    <div className="admin-person-identity">
                                        <b className="tone-manager">ACT</b>
                                        <div>
                                            <strong>{log.action}</strong>
                                            <small>{log.user?.name || 'Systeme'} · {log.user?.email || '—'}</small>
                                        </div>
                                    </div>
                                    <div className="admin-person-meta">
                                        <span>{formatDate(log.created_at)}</span>
                                        <small>{log.ip_address || '—'}</small>
                                    </div>
                                    <div className="admin-person-meta">
                                        <span>{log.location?.name || '—'}</span>
                                        <small>{log.auditable_type ? String(log.auditable_type).split('\\').pop() : '—'}</small>
                                    </div>
                                </article>
                            ))}
                        </div>
                    )}
                </section>
            )}

            {!loading && !loadingList && section === 'incidents' && (
                <section className="admin-directory-card">
                    <div className="admin-directory-head">
                        <div>
                            <strong>Incidents de securite</strong>
                            <small>{incidents.length} resultat(s)</small>
                        </div>
                        <div className="table-header-actions">
                            {canCreate && (
                                <Link className="primary-button button-sm" to="/modules/audit/create">Nouvel incident</Link>
                            )}
                        </div>
                    </div>
                    <div className="roles-toolbar" style={{ margin: 16, boxShadow: 'none' }}>
                        <div className="roles-search">
                            <label htmlFor="inc-search">Rechercher</label>
                            <input id="inc-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Reference, titre..." />
                        </div>
                        <div className="roles-search">
                            <label htmlFor="inc-status">Statut</label>
                            <select id="inc-status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                                <option value="">Tous</option>
                                <option value="open">Ouvert</option>
                                <option value="investigating">En cours</option>
                                <option value="mitigated">Mitige</option>
                                <option value="closed">Clos</option>
                            </select>
                        </div>
                    </div>
                    {incidents.length === 0 ? (
                        <ResourceEmpty title="Aucun incident" text="Enregistrez un incident de securite." actionTo={canCreate ? '/modules/audit/create' : null} actionLabel="Creer" />
                    ) : (
                        <div className="admin-directory-list">
                            {incidents.map((item) => (
                                <article className="admin-person-row resource-record-row" key={item.id}>
                                    <div className="admin-person-identity">
                                        <b className="tone-agent">INC</b>
                                        <div>
                                            <strong>{item.reference} · {item.title}</strong>
                                            <small>{item.category || '—'} · {item.location?.name || '—'}</small>
                                        </div>
                                    </div>
                                    <div className="admin-person-meta">
                                        <span>{item.severity}</span>
                                        <small>{formatDate(item.created_at)}</small>
                                    </div>
                                    <div className="admin-person-status">
                                        <i className={`status-pill ${statusTone(item.status)}`}>{item.status}</i>
                                    </div>
                                </article>
                            ))}
                        </div>
                    )}
                </section>
            )}

            {!loading && section === 'create' && canCreate && (
                <form className="admin-create-page" onSubmit={submitIncident}>
                    <section className="admin-form-card">
                        <div className="admin-form-section">
                            <div className="admin-form-section-head">
                                <strong>Nouvel incident de securite</strong>
                                <small>Signalement et suivi d'incident.</small>
                            </div>
                            <div className="admin-form-grid">
                                <label className="span-2">Titre<input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required /></label>
                                <label>Categorie<input value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} /></label>
                                <label>Severite
                                    <select value={form.severity} onChange={(e) => setForm({ ...form, severity: e.target.value })}>
                                        <option value="low">Faible</option>
                                        <option value="medium">Moyenne</option>
                                        <option value="high">Elevee</option>
                                        <option value="critical">Critique</option>
                                    </select>
                                </label>
                                <label>Statut
                                    <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                                        <option value="open">Ouvert</option>
                                        <option value="investigating">En cours</option>
                                        <option value="mitigated">Mitige</option>
                                        <option value="closed">Clos</option>
                                    </select>
                                </label>
                                <label>Localisation
                                    <select value={form.location_id} onChange={(e) => setForm({ ...form, location_id: e.target.value })}>
                                        <option value="">—</option>
                                        {locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                                    </select>
                                </label>
                                <label className="span-2">Description
                                    <textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={3} />
                                </label>
                                <label className="span-2">Mitigation
                                    <textarea value={form.mitigation} onChange={(e) => setForm({ ...form, mitigation: e.target.value })} rows={2} />
                                </label>
                            </div>
                        </div>
                    </section>
                    <div className="roles-savebar dirty">
                        <div>
                            <strong>Pret a enregistrer</strong>
                            <small>Securite systeme · incident</small>
                        </div>
                        <div className="roles-savebar-actions">
                            <Button type="button" variant="ghost" onClick={() => navigate('/modules/audit/incidents')} disabled={submitting}>Annuler</Button>
                            <Button loading={submitting}>Enregistrer</Button>
                        </div>
                    </div>
                </form>
            )}
        </ResourceShell>
    );
}
