import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api, validationSummary } from '../../api/client';
import { Button } from '../../components/ui/Button';
import { useToast } from '../../components/ui/ToastProvider';
import { useAuth } from '../../hooks/useAuth';

export default function ProfilePage() {
    const { auth, updateProfile, refresh } = useAuth();
    const toast = useToast();
    const security = auth.security || {};
    const [form, setForm] = useState({
        name: auth.user?.name || '',
        phone: auth.user?.phone || '',
        job_title: auth.user?.job_title || '',
        password: '',
        password_confirmation: '',
    });
    const [mfa, setMfa] = useState({ secret: '', otpauth_url: '', code: '', disableCode: '', disablePassword: '' });
    const [error, setError] = useState('');
    const [submitting, setSubmitting] = useState(false);

    async function submit(event) {
        event.preventDefault();
        setSubmitting(true);
        setError('');

        try {
            await updateProfile(form);
            toast.success('Profil mis a jour.');
            setForm((current) => ({ ...current, password: '', password_confirmation: '' }));
        } catch (requestError) {
            const message = validationSummary(requestError);
            setError(message);
            toast.error(message);
        } finally {
            setSubmitting(false);
        }
    }

    async function startMfa() {
        setSubmitting(true);
        try {
            const response = await api('/mfa/setup', { method: 'POST', body: {} });
            setMfa((current) => ({
                ...current,
                secret: response.secret || '',
                otpauth_url: response.otpauth_url || '',
                code: '',
            }));
            toast.info('Scannez le secret puis confirmez avec un code.');
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        } finally {
            setSubmitting(false);
        }
    }

    async function confirmMfa(event) {
        event.preventDefault();
        setSubmitting(true);
        try {
            await api('/mfa/confirm', { method: 'POST', body: { code: mfa.code } });
            await refresh();
            setMfa({ secret: '', otpauth_url: '', code: '', disableCode: '', disablePassword: '' });
            toast.success('MFA activee.');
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
                body: { code: mfa.disableCode, password: mfa.disablePassword },
            });
            await refresh();
            setMfa({ secret: '', otpauth_url: '', code: '', disableCode: '', disablePassword: '' });
            toast.success('MFA desactivee.');
        } catch (requestError) {
            toast.error(validationSummary(requestError));
        } finally {
            setSubmitting(false);
        }
    }

    return (
        <form className="admin-workspace admin-create-page" onSubmit={submit}>
            <section className="roles-hero admin-hero">
                <div>
                    <p className="eyebrow">Compte utilisateur</p>
                    <h3>Mon profil</h3>
                    <p>Mettez a jour votre identite, vos coordonnees et votre mot de passe.</p>
                </div>
                <div className="roles-hero-meta">
                    <span className="role-chip">{auth.user?.role || 'Compte'}</span>
                    <small>{auth.user?.email}</small>
                </div>
            </section>

            {(security.must_change_password || (security.mfa_recommended && !security.mfa_active)) && (
                <section className="hr-alert-grid" aria-label="Alertes securite profil">
                    {security.must_change_password && (
                        <article className="tone-warning">
                            <strong>Mot de passe a renouveler</strong>
                            <span>Changez votre mot de passe ci-dessous (politique FACOM).</span>
                        </article>
                    )}
                    {security.mfa_recommended && !security.mfa_active && (
                        <article className="tone-warning">
                            <strong>MFA recommande</strong>
                            <span>Activez le second facteur pour les roles Admin. <Link to="/modules/audit/policy">Module Securite</Link></span>
                        </article>
                    )}
                </section>
            )}

            <section className="admin-form-card">
                <div className="admin-form-section">
                    <div className="admin-form-section-head">
                        <strong>Informations personnelles</strong>
                        <small>Ces informations apparaissent dans la barre laterale et les audits.</small>
                    </div>
                    {error && <p className="form-error" role="alert">{error}</p>}
                    <div className="admin-form-grid">
                        <label htmlFor="profile-name">Nom
                            <input id="profile-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
                        </label>
                        <label htmlFor="profile-phone">Telephone
                            <input id="profile-phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
                        </label>
                        <label htmlFor="profile-job" className="span-2">Fonction
                            <input id="profile-job" value={form.job_title} onChange={(e) => setForm({ ...form, job_title: e.target.value })} />
                        </label>
                    </div>
                </div>
                <div className="admin-form-section">
                    <div className="admin-form-section-head">
                        <strong>Mot de passe</strong>
                        <small>{security.password_policy?.description || 'Minimum 12 caracteres, majuscules, chiffres et symboles.'}</small>
                    </div>
                    <div className="admin-form-grid">
                        <label htmlFor="profile-password">Nouveau mot de passe
                            <input id="profile-password" type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} autoComplete="new-password" />
                        </label>
                        <label htmlFor="profile-confirmation">Confirmation
                            <input id="profile-confirmation" type="password" value={form.password_confirmation} onChange={(e) => setForm({ ...form, password_confirmation: e.target.value })} autoComplete="new-password" />
                        </label>
                    </div>
                </div>
                <div className="admin-form-section">
                    <div className="admin-form-section-head">
                        <strong>Authentification MFA (TOTP)</strong>
                        <small>{security.mfa_active ? 'MFA activee sur ce compte.' : 'Application Authenticator / FreeOTP recommandee.'}</small>
                    </div>
                    {!security.mfa_active && !mfa.secret && (
                        <Button type="button" variant="ghost" disabled={submitting} onClick={startMfa}>Activer MFA</Button>
                    )}
                    {!security.mfa_active && mfa.secret && (
                        <div className="admin-form-grid" onSubmit={confirmMfa}>
                            <label className="span-2">Secret TOTP
                                <input value={mfa.secret} readOnly />
                            </label>
                            {mfa.otpauth_url && (
                                <p className="span-2"><small><a href={mfa.otpauth_url}>Ouvrir otpauth</a></small></p>
                            )}
                            <label>Code de confirmation
                                <input value={mfa.code} onChange={(e) => setMfa({ ...mfa, code: e.target.value })} />
                            </label>
                            <div className="roles-savebar-actions">
                                <Button type="button" loading={submitting} onClick={confirmMfa}>Confirmer MFA</Button>
                            </div>
                        </div>
                    )}
                    {security.mfa_active && (
                        <div className="admin-form-grid">
                            <label>Code MFA
                                <input value={mfa.disableCode} onChange={(e) => setMfa({ ...mfa, disableCode: e.target.value })} />
                            </label>
                            <label>Mot de passe
                                <input type="password" value={mfa.disablePassword} onChange={(e) => setMfa({ ...mfa, disablePassword: e.target.value })} />
                            </label>
                            <div className="roles-savebar-actions">
                                <Button type="button" variant="ghost" loading={submitting} onClick={disableMfa}>Desactiver MFA</Button>
                            </div>
                        </div>
                    )}
                </div>
            </section>

            <div className="roles-savebar dirty">
                <div>
                    <strong>Enregistrer le profil</strong>
                    <small>{form.name || auth.user?.name}</small>
                </div>
                <div className="roles-savebar-actions">
                    <Button loading={submitting}>Mettre a jour</Button>
                </div>
            </div>
        </form>
    );
}
