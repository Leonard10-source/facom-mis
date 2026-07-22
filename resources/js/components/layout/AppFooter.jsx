export function AppFooter({ variant = 'app' }) {
    const year = new Date().getFullYear();

    return (
        <footer className={`app-footer app-footer-${variant}`} role="contentinfo">
            <div className="app-footer-inner">
                <p className="app-footer-brand">
                    <strong>FACOM MIS</strong>
                    <span>Management Information System</span>
                </p>
                <p className="app-footer-copy">
                    © {year} Fondation Actions Communes · Tous droits reserves.
                </p>
            </div>
        </footer>
    );
}
