import { Component } from 'react';

export class ErrorBoundary extends Component {
    constructor(props) {
        super(props);
        this.state = { error: null };
    }

    static getDerivedStateFromError(error) {
        return { error };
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
