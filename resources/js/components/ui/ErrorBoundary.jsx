import { Component } from 'react';

function isStaleAssetError(error) {
    const message = error?.message || '';
    return /Unable to preload CSS|Failed to fetch dynamically imported module|Loading CSS chunk|Loading chunk .* failed/i.test(message);
}

export class ErrorBoundary extends Component {
    constructor(props) {
        super(props);
        this.state = { error: null };
    }

    static getDerivedStateFromError(error) {
        return { error };
    }

    componentDidCatch(error) {
        if (typeof window === 'undefined' || !isStaleAssetError(error)) {
            return;
        }

        const key = 'facom_asset_reload';
        const lastReload = Number(sessionStorage.getItem(key) || 0);
        if (Date.now() - lastReload < 15000) {
            return;
        }

        sessionStorage.setItem(key, String(Date.now()));
        window.location.reload();
    }

    render() {
        if (this.state.error) {
            return (
                <main className="login-shell">
                    <section className="login-card">
                        <p className="eyebrow">Erreur application</p>
                        <h1>FACOM MIS a rencontre un probleme.</h1>
                        <p>{this.state.error.message || 'Rechargez la page ou contactez un administrateur.'}</p>
                        <button className="primary-button" type="button" onClick={() => window.location.reload()}>Recharger</button>
                    </section>
                </main>
            );
        }

        return this.props.children;
    }
}
