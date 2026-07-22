import { Link } from 'react-router-dom';

export function Topbar({ user, onLogout }) {
    const initials = (user?.name || 'U').slice(0, 2).toUpperCase();

    return (
        <header className="topbar">
            <div className="topbar-title">
                <h1>FACOM MIS</h1>
                <span>Operations, programmes et gouvernance</span>
            </div>
            <div className="topbar-actions">
                <button className="topbar-icon-button" type="button" aria-label="Notifications">
                    <span>3</span>
                </button>
                <Link className="topbar-profile" to="/profile">
                    <b>{initials}</b>
                    <span>
                        <strong>{user?.name || 'Profil'}</strong>
                        <small>{user?.role || 'Utilisateur'}</small>
                    </span>
                </Link>
                <button className="danger-button" type="button" onClick={onLogout}>Deconnexion</button>
            </div>
        </header>
    );
}
