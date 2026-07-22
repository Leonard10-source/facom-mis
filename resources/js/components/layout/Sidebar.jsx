import { useEffect, useMemo, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { resolveModule } from '../../api/endpoints';
import { groupMenusByDomain, moduleMenuPath, moduleSectionLinks } from '../../navigation/facomNavigation';
import { readableMenus } from '../../utils/permissions';
import { BrandLogo } from '../shared/BrandLogo';
import { MenuIcon } from '../shared/MenuIcon';

function NavItem({ to, icon, children, end = false, isActivePath }) {
    return (
        <NavLink
            to={to}
            end={end}
            className={({ isActive }) => {
                const active = typeof isActivePath === 'function' ? isActivePath() : isActive;
                return active ? 'nav-item active' : 'nav-item';
            }}
        >
            <b><MenuIcon name={icon} /></b>
            <span>{children}</span>
        </NavLink>
    );
}

export function Sidebar({ auth }) {
    const menus = readableMenus(auth);
    const location = useLocation();
    const dashboard = menus.find((menu) => menu.key === 'dashboard');
    const domains = useMemo(() => groupMenusByDomain(menus), [menus]);
    const activeDomainKey = domains.find((domain) => domain.items.some((menu) => isMenuActive(menu.key)))?.key;
    const [openDomains, setOpenDomains] = useState(() => new Set());
    const [openMenus, setOpenMenus] = useState(() => new Set());

    function isMenuActive(menuKey) {
        if (menuKey === 'settings') {
            return location.pathname.startsWith('/admin');
        }

        return location.pathname === `/modules/${menuKey}`
            || location.pathname.startsWith(`/modules/${menuKey}/`);
    }

    function toggleDomain(domainKey) {
        setOpenDomains((current) => {
            const next = new Set(current);
            if (next.has(domainKey)) next.delete(domainKey);
            else next.add(domainKey);
            return next;
        });
    }

    function toggleMenu(menuKey) {
        setOpenMenus((current) => {
            const next = new Set(current);
            if (next.has(menuKey)) next.delete(menuKey);
            else next.add(menuKey);
            return next;
        });
    }

    useEffect(() => {
        if (!activeDomainKey) return;

        setOpenDomains((current) => {
            if (current.has(activeDomainKey)) return current;
            const next = new Set(current);
            next.add(activeDomainKey);
            return next;
        });
    }, [activeDomainKey]);

    useEffect(() => {
        const activeMenu = menus.find((menu) => isMenuActive(menu.key));
        if (!activeMenu || activeMenu.key === 'dashboard') return;

        setOpenMenus((current) => {
            if (current.has(activeMenu.key)) return current;
            const next = new Set(current);
            next.add(activeMenu.key);
            return next;
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [location.pathname, menus]);

    return (
        <aside className="sidebar">
            <div className="sidebar-brand">
                <BrandLogo
                    size="sidebar"
                    title="FACOM MIS"
                    subtitle="Systeme d'information"
                />
            </div>
            <nav className="nav-list" aria-label="Navigation principale">
                <NavItem to="/dashboard" icon="dashboard" end>
                    {dashboard?.name || 'Tableau de bord'}
                </NavItem>

                <div className="nav-section">Modules</div>
                {domains.map((domain) => {
                    const active = domain.key === activeDomainKey;
                    const open = openDomains.has(domain.key);

                    return (
                        <section className="nav-domain" key={domain.key}>
                            <button
                                aria-expanded={open}
                                className={active ? 'nav-domain-button active' : 'nav-domain-button'}
                                onClick={() => toggleDomain(domain.key)}
                                type="button"
                            >
                                <b><MenuIcon name={domain.icon} /></b>
                                <span>
                                    <strong>{domain.label}</strong>
                                    <small>{domain.description}</small>
                                </span>
                                <i>{open ? '-' : '+'}</i>
                            </button>

                            {open && (
                                <div className="nav-domain-submenu">
                                    {domain.items.map((menu) => {
                                        const meta = resolveModule(menu.key);
                                        const icon = menu.key === 'settings' ? 'settings' : meta.icon;
                                        const sections = moduleSectionLinks(menu.key, auth);
                                        const menuOpen = openMenus.has(menu.key) || isMenuActive(menu.key);

                                        return (
                                            <div className={`nav-module-block${menuOpen ? ' open' : ''}${isMenuActive(menu.key) ? ' active' : ''}`} key={menu.key}>
                                                <div className="nav-module-row">
                                                    <NavItem
                                                        to={moduleMenuPath(menu.key)}
                                                        icon={icon}
                                                        isActivePath={() => isMenuActive(menu.key)}
                                                    >
                                                        {menu.name || meta.label}
                                                    </NavItem>
                                                    {sections.length > 0 && (
                                                        <button
                                                            type="button"
                                                            className="nav-module-toggle"
                                                            aria-expanded={menuOpen}
                                                            aria-label={`${menuOpen ? 'Replier' : 'Ouvrir'} ${menu.name || meta.label}`}
                                                            onClick={() => toggleMenu(menu.key)}
                                                        >
                                                            {menuOpen ? '−' : '+'}
                                                        </button>
                                                    )}
                                                </div>

                                                {menuOpen && (
                                                    <div className="nav-submenu">
                                                        {sections.map((item) => (
                                                            <NavLink
                                                                key={item.to}
                                                                to={item.to}
                                                                className={({ isActive }) => (isActive ? 'nav-subitem active' : 'nav-subitem')}
                                                            >
                                                                {item.label}
                                                            </NavLink>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </section>
                    );
                })}
            </nav>
            <div className="sidebar-user-card">
                <b>{(auth.user?.name || 'U').slice(0, 1).toUpperCase()}</b>
                <span>
                    <strong>{auth.user?.name || 'Utilisateur'}</strong>
                    <small>{auth.user?.role || 'Compte FACOM'}</small>
                </span>
            </div>
        </aside>
    );
}
