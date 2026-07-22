import { Outlet } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { useInactivityGuard } from '../../hooks/useInactivityGuard';
import { AppFooter } from './AppFooter';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';

export function Shell() {
    const { auth, logout } = useAuth();
    const warning = useInactivityGuard(logout);

    return (
        <>
            <a className="skip-link" href="#main-content">Aller au contenu</a>
            <Sidebar auth={auth} />
            <div className="app-shell">
                <main id="main-content" className="main-content">
                    <Topbar user={auth.user} onLogout={logout} />
                    {warning && (
                        <div className="alert-banner" role="alert">
                            Session inactive: vous serez deconnecte automatiquement apres 5 minutes.
                        </div>
                    )}
                    <div className="main-outlet">
                        <Outlet />
                    </div>
                    <AppFooter />
                </main>
            </div>
        </>
    );
}
