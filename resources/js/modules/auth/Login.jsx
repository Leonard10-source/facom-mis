import { useEffect, useMemo, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { validationSummary } from '../../api/client';
import { AppFooter } from '../../components/layout/AppFooter';
import { BrandLogo } from '../../components/shared/BrandLogo';
import { Button } from '../../components/ui/Button';
import { useToast } from '../../components/ui/ToastProvider';
import { useAuth } from '../../hooks/useAuth';

const REMEMBER_KEY = 'facom.login.remember';
const EMAIL_KEY = 'facom.login.email';
const KNOWN_EMAILS_KEY = 'facom.login.knownEmails';
const MAX_KNOWN_EMAILS = 8;

function readKnownEmails() {
    try {
        const raw = localStorage.getItem(KNOWN_EMAILS_KEY);
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed)
            ? parsed.filter((value) => typeof value === 'string' && value.includes('@')).slice(0, MAX_KNOWN_EMAILS)
            : [];
    } catch {
        return [];
    }
}

function rememberEmail(email, enabled) {
    const normalized = String(email || '').trim().toLowerCase();

    if (enabled && normalized) {
        localStorage.setItem(REMEMBER_KEY, '1');
        localStorage.setItem(EMAIL_KEY, normalized);
        const next = [normalized, ...readKnownEmails().filter((item) => item !== normalized)].slice(0, MAX_KNOWN_EMAILS);
        localStorage.setItem(KNOWN_EMAILS_KEY, JSON.stringify(next));
        return;
    }

    localStorage.removeItem(REMEMBER_KEY);
    localStorage.removeItem(EMAIL_KEY);
}

export default function Login() {
    const { isAuthenticated, login, verifyMfa } = useAuth();
    const toast = useToast();
    const location = useLocation();
    const [form, setForm] = useState({ email: '', password: '' });
    const [mfaCode, setMfaCode] = useState('');
    const [mfaPending, setMfaPending] = useState(false);
    const [rememberMe, setRememberMe] = useState(false);
    const [knownEmails, setKnownEmails] = useState([]);
    const [error, setError] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [showPassword, setShowPassword] = useState(false);

    useEffect(() => {
        const remembered = localStorage.getItem(REMEMBER_KEY) === '1';
        const savedEmail = localStorage.getItem(EMAIL_KEY) || '';
        const emails = readKnownEmails();

        setRememberMe(remembered);
        setKnownEmails(emails);
        if (remembered && savedEmail) {
            setForm((current) => ({ ...current, email: savedEmail }));
        }
    }, []);

    const emailSuggestions = useMemo(() => {
        const needle = form.email.trim().toLowerCase();
        if (!needle) return knownEmails;
        return knownEmails.filter((email) => email.includes(needle));
    }, [form.email, knownEmails]);

    if (isAuthenticated) {
        return <Navigate to={location.state?.from?.pathname || '/dashboard'} replace />;
    }

    async function submit(event) {
        event.preventDefault();
        setSubmitting(true);
        setError('');

        try {
            if (mfaPending) {
                await verifyMfa(String(mfaCode || '').trim());
                rememberEmail(form.email, rememberMe);
                setKnownEmails(readKnownEmails());
                setMfaPending(false);
                setMfaCode('');
                toast.success('Connexion reussie.');
            } else {
                const credentials = {
                    email: String(form.email || '').trim().toLowerCase(),
                    password: form.password,
                    remember: rememberMe,
                };
                const data = await login(credentials);
                if (data?.mfa_required) {
                    setMfaPending(true);
                    setError('');
                    toast.info(data.message || 'Saisissez votre code MFA.');
                } else {
                    rememberEmail(credentials.email, rememberMe);
                    setKnownEmails(readKnownEmails());
                    toast.success('Connexion reussie.');
                }
            }
        } catch (requestError) {
            const locked = requestError?.status === 423 || Boolean(requestError?.payload?.locked);
            const message = locked
                ? (requestError?.message || 'Compte verrouille — contactez l\'administrateur systeme.')
                : validationSummary(requestError);
            setError(message);
            toast.error(message);
        } finally {
            setSubmitting(false);
        }
    }

    return (
        <main className="login-shell login-shell-motion">
            <div className="login-stage">
                <section className="login-visual" aria-label="Presentation FACOM">
                    <div className="login-visual-atmosphere" aria-hidden="true" />
                    <div className="login-visual-mesh" aria-hidden="true" />
                    <div className="login-visual-sheen" aria-hidden="true" />
                    <div className="login-visual-orb login-visual-orb-a" aria-hidden="true" />
                    <div className="login-visual-orb login-visual-orb-b" aria-hidden="true" />

                    <div className="login-visual-content">
                        <div className="login-brand-lockup login-reveal login-reveal-1">
                            <BrandLogo
                                className="login-brand-pulse"
                                size="hero"
                                title="FACOM"
                                subtitle="Systeme d'information"
                            />
                            <p className="login-lede">
                                Une plateforme unique pour piloter programmes, operations et gouvernance
                                a l&apos;echelle internationale.
                            </p>
                        </div>

                        <ul className="login-mission-lines login-reveal login-reveal-2">
                            <li>
                                <strong>Programmes &amp; impact</strong>
                                <span>Suivi terrain, MEAL et beneficiaires</span>
                            </li>
                            <li>
                                <strong>Operations securisees</strong>
                                <span>Acces par role, localisation et audit</span>
                            </li>
                            <li>
                                <strong>Gouvernance claire</strong>
                                <span>Documents, finances et validations</span>
                            </li>
                        </ul>

                        <p className="login-visual-foot login-reveal login-reveal-3">Fondation Actions Communes · Acces reserve</p>
                    </div>
                </section>

                <section className="login-panel">
                    <form
                        className="login-form login-reveal login-reveal-4"
                        method="post"
                        action="/login"
                        autoComplete="on"
                        onSubmit={submit}
                        noValidate
                    >
                        <header className="login-form-head">
                            <div className="login-form-brand">
                                <BrandLogo size="sm" showWordmark={false} />
                            </div>
                            <p className="login-form-kicker">Espace securise</p>
                            <h2>{mfaPending ? 'Verification MFA' : 'Connexion'}</h2>
                            <p>
                                {mfaPending
                                    ? `Saisissez le code TOTP pour ${form.email}.`
                                    : 'Identifiez-vous avec votre compte professionnel FACOM.'}
                            </p>
                        </header>

                        {error && (
                            <p className={`form-error login-form-error${error.toLowerCase().includes('verrouille') ? ' login-form-error-locked' : ''}`} role="alert">
                                {error}
                            </p>
                        )}

                        <div className="login-fields">
                            {!mfaPending && (
                                <>
                                    <label htmlFor="email">Email
                                        <input
                                            id="email"
                                            name="username"
                                            type="email"
                                            autoComplete="username"
                                            inputMode="email"
                                            list="facom-known-emails"
                                            placeholder="prenom.nom@facom.org"
                                            value={form.email}
                                            onChange={(e) => setForm({ ...form, email: e.target.value })}
                                            required
                                        />
                                    </label>
                                    <datalist id="facom-known-emails">
                                        {emailSuggestions.map((email) => (
                                            <option key={email} value={email} />
                                        ))}
                                    </datalist>

                                    <label htmlFor="password">Mot de passe
                                        <div className="login-password-field">
                                            <input
                                                id="password"
                                                name="password"
                                                type={showPassword ? 'text' : 'password'}
                                                autoComplete="current-password"
                                                placeholder="Votre mot de passe"
                                                value={form.password}
                                                onChange={(e) => setForm({ ...form, password: e.target.value })}
                                                required
                                            />
                                            <button
                                                type="button"
                                                className="login-password-toggle"
                                                onClick={() => setShowPassword((value) => !value)}
                                                aria-pressed={showPassword}
                                                aria-label={showPassword ? 'Masquer' : 'Afficher'}
                                            >
                                                {showPassword ? 'Masquer' : 'Afficher'}
                                            </button>
                                        </div>
                                    </label>

                                    <label className="login-remember" htmlFor="remember-me">
                                        <input
                                            id="remember-me"
                                            name="remember"
                                            type="checkbox"
                                            checked={rememberMe}
                                            onChange={(e) => {
                                                const enabled = e.target.checked;
                                                setRememberMe(enabled);
                                                if (!enabled) {
                                                    rememberEmail('', false);
                                                }
                                            }}
                                        />
                                        <span>
                                            <strong>Memoriser mon email</strong>
                                            <small>Suggestions et saisie rapide sur cet appareil</small>
                                        </span>
                                    </label>
                                </>
                            )}

                            {mfaPending && (
                                <>
                                    <label htmlFor="mfa-code">Code MFA
                                        <input
                                            id="mfa-code"
                                            name="mfa_code"
                                            type="text"
                                            inputMode="numeric"
                                            autoComplete="one-time-code"
                                            placeholder="123456"
                                            value={mfaCode}
                                            onChange={(e) => setMfaCode(e.target.value)}
                                            required
                                            autoFocus
                                        />
                                    </label>
                                    <button
                                        type="button"
                                        className="ghost-button"
                                        onClick={() => {
                                            setMfaPending(false);
                                            setMfaCode('');
                                            setError('');
                                        }}
                                    >
                                        Retour a la connexion
                                    </button>
                                </>
                            )}
                        </div>

                        <Button className="login-submit" loading={submitting} size="lg">
                            {mfaPending ? 'Valider le code' : 'Se connecter'}
                        </Button>

                        <div className="login-trust">
                            <p>
                                <strong>Session protegee</strong>
                                Le mot de passe n&apos;est jamais enregistre localement. Utilisez aussi le gestionnaire
                                du navigateur pour les suggestions de connexion.
                            </p>
                        </div>

                        <AppFooter variant="login" />
                    </form>
                </section>
            </div>
        </main>
    );
}
