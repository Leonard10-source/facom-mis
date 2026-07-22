import { Link, Navigate, useParams } from 'react-router-dom';
import PermissionsAdmin from './PermissionsAdmin';
import { LocationsCreate, LocationsList } from './LocationsAdmin';
import { UsersCreate, UsersList } from './UsersAdmin';

function PageActions({ links, current }) {
    return (
        <div className="module-submenu admin-submenu">
            {links.map(([to, label]) => (
                <Link key={to} to={to} className={current === to ? 'active' : undefined}>{label}</Link>
            ))}
        </div>
    );
}

const pageCopy = {
    'users-list': {
        title: 'Liste des utilisateurs',
        subtitle: 'Annuaire moderne des comptes, roles et perimetres d\'acces.',
        accent: 'blue',
    },
    'users-create': {
        title: 'Creer un utilisateur',
        subtitle: 'Provisionnement guide : identite, securite, role et localisation.',
        accent: 'blue',
    },
    'locations-list': {
        title: 'Liste des localisations',
        subtitle: 'Sites et antennes operationnelles pour structurer le terrain.',
        accent: 'green',
    },
    'locations-create': {
        title: 'Creer une localisation',
        subtitle: 'Ajoutez un site FACOM avec code, geographie et statut.',
        accent: 'green',
    },
    permissions: {
        title: 'Roles & acces',
        subtitle: 'Matrice moderne de gouvernance : roles, domaines metier et droits granulaires.',
        accent: 'green',
    },
};

export default function AdminPage() {
    const { section = 'users', view } = useParams();
    const normalizedView = view || (section === 'permissions' ? 'manage' : 'list');

    if (!['users', 'locations', 'permissions'].includes(section)) {
        return <Navigate to="/admin/users/list" replace />;
    }

    const pageKey = section === 'permissions'
        ? 'permissions'
        : `${section}-${normalizedView === 'create' ? 'create' : 'list'}`;
    const copy = pageCopy[pageKey] || pageCopy['users-list'];
    const currentPath = section === 'permissions'
        ? '/admin/permissions'
        : `/admin/${section}/${normalizedView === 'create' ? 'create' : 'list'}`;

    return (
        <div className="management-page management-page-access">
            <section className={`module-header-card ${copy.accent}`}>
                <div>
                    <p className="eyebrow">Administration</p>
                    <h2>{copy.title}</h2>
                    <p>{copy.subtitle}</p>
                </div>
            </section>
            <PageActions
                current={currentPath}
                links={[
                    ['/admin/users/list', 'Liste utilisateurs'],
                    ['/admin/users/create', 'Creer utilisateur'],
                    ['/admin/locations/list', 'Liste localisations'],
                    ['/admin/locations/create', 'Creer localisation'],
                    ['/admin/permissions', 'Roles & acces'],
                ]}
            />
            {section === 'locations'
                ? normalizedView === 'create' ? <LocationsCreate /> : <LocationsList />
                : section === 'permissions'
                    ? <PermissionsAdmin />
                    : normalizedView === 'create' ? <UsersCreate /> : <UsersList />}
        </div>
    );
}
