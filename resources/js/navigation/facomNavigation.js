import { can } from '../utils/permissions';

export const adminLinks = [
    ['/admin/users/list', 'Liste utilisateurs', 'users'],
    ['/admin/users/create', 'Creer utilisateur', 'users'],
    ['/admin/locations/list', 'Liste localisations', 'map-pin'],
    ['/admin/locations/create', 'Creer localisation', 'map-pin'],
    ['/admin/permissions', 'Roles & acces', 'settings'],
];

export const navigationDomains = [
    {
        key: 'administration',
        label: 'Administration & pilotage',
        shortLabel: 'Pilotage',
        description: 'Parametres, BI et securite systeme',
        icon: 'settings',
        accent: 'blue',
        menus: ['settings', 'executive', 'audit'],
    },
    {
        key: 'resources',
        label: 'Ressources internes',
        shortLabel: 'Ressources',
        description: 'RH, GED, formations et actifs',
        icon: 'users',
        accent: 'green',
        menus: ['hr', 'documents', 'training', 'assets'],
    },
    {
        key: 'programs',
        label: 'Programmes & impact',
        shortLabel: 'Programmes',
        description: 'Projets, MEAL et beneficiaires',
        icon: 'folder-kanban',
        accent: 'blue',
        menus: ['projects', 'meal', 'beneficiaries'],
    },
    {
        key: 'finance',
        label: 'Finances & conformite',
        shortLabel: 'Finances',
        description: 'Budgets, risques et achats',
        icon: 'wallet',
        accent: 'green',
        menus: ['finance', 'risks', 'procurement'],
    },
    {
        key: 'engagement',
        label: 'Engagement & redevabilite',
        shortLabel: 'Engagement',
        description: 'Portail, alertes, workflows et feedback',
        icon: 'messages',
        accent: 'red',
        menus: ['portal', 'notifications', 'workflow', 'communication', 'feedback'],
    },
    {
        key: 'field',
        label: 'Operations terrain',
        shortLabel: 'Terrain',
        description: 'Mobile, logistique, SIG et partenariats',
        icon: 'warehouse',
        accent: 'blue',
        menus: ['mobile', 'logistics', 'partnerships', 'gis'],
    },
];

export function moduleMenuPath(menuKey) {
    if (menuKey === 'settings') return '/admin/users/list';
    return `/modules/${menuKey}/overview`;
}

export function moduleSectionLinks(menuKey, auth) {
    if (menuKey === 'settings') {
        return adminLinks.map(([to, label]) => ({ to, label, section: to }));
    }

    if (menuKey === 'hr') {
        const hrLinks = [
            { to: '/modules/hr/overview', label: "Vue d'ensemble", section: 'overview' },
            { to: '/modules/hr/records', label: 'Employes', section: 'records' },
            { to: '/modules/hr/contracts', label: 'Contrats', section: 'contracts' },
            { to: '/modules/hr/leaves', label: 'Conges', section: 'leaves' },
            { to: '/modules/hr/timesheets', label: 'Temps', section: 'timesheets' },
            { to: '/modules/hr/payroll', label: 'Paie', section: 'payroll' },
            { to: '/modules/hr/reviews', label: 'Evaluations', section: 'reviews' },
        ];

        if (can(auth, 'hr', 'create')) {
            hrLinks.push({ to: '/modules/hr/create', label: 'Creer', section: 'create' });
        }

        if (can(auth, 'hr', 'export')) {
            hrLinks.push({ to: '/modules/hr/exports', label: 'Exports', section: 'exports' });
        }

        return hrLinks;
    }

    if (menuKey === 'documents') {
        const gedLinks = [
            { to: '/modules/documents/overview', label: "Vue d'ensemble", section: 'overview' },
            { to: '/modules/documents/records', label: 'Documents', section: 'records' },
            { to: '/modules/documents/folders', label: 'Dossiers', section: 'folders' },
            { to: '/modules/documents/validation', label: 'Validation', section: 'validation' },
            { to: '/modules/documents/expiring', label: 'Echeances', section: 'expiring' },
        ];

        if (can(auth, 'documents', 'create')) {
            gedLinks.push({ to: '/modules/documents/create', label: 'Deposer', section: 'create' });
        }

        if (can(auth, 'documents', 'export')) {
            gedLinks.push({ to: '/modules/documents/exports', label: 'Exports', section: 'exports' });
        }

        return gedLinks;
    }

    if (menuKey === 'finance') {
        const financeLinks = [
            { to: '/modules/finance/overview', label: "Vue d'ensemble", section: 'overview' },
            { to: '/modules/finance/records', label: 'Budgets', section: 'records' },
            { to: '/modules/finance/expenses', label: 'Depenses', section: 'expenses' },
            { to: '/modules/finance/cash', label: 'Tresorerie', section: 'cash' },
            { to: '/modules/finance/approvals', label: 'Approbations', section: 'approvals' },
        ];

        if (can(auth, 'finance', 'create')) {
            financeLinks.push({ to: '/modules/finance/create', label: 'Creer', section: 'create' });
        }

        if (can(auth, 'finance', 'export')) {
            financeLinks.push({ to: '/modules/finance/exports', label: 'Exports', section: 'exports' });
        }

        return financeLinks;
    }

    if (menuKey === 'projects') {
        const projectLinks = [
            { to: '/modules/projects/overview', label: "Vue d'ensemble", section: 'overview' },
            { to: '/modules/projects/records', label: 'Portefeuille', section: 'records' },
            { to: '/modules/projects/activities', label: 'Activites', section: 'activities' },
            { to: '/modules/projects/stakeholders', label: 'Partenaires', section: 'stakeholders' },
        ];

        if (can(auth, 'projects', 'create')) {
            projectLinks.push({ to: '/modules/projects/create', label: 'Creer', section: 'create' });
        }

        if (can(auth, 'projects', 'export')) {
            projectLinks.push({ to: '/modules/projects/exports', label: 'Exports', section: 'exports' });
        }

        return projectLinks;
    }

    if (menuKey === 'beneficiaries') {
        const beneficiaryLinks = [
            { to: '/modules/beneficiaries/overview', label: "Vue d'ensemble", section: 'overview' },
            { to: '/modules/beneficiaries/records', label: 'Registre', section: 'records' },
            { to: '/modules/beneficiaries/households', label: 'Menages', section: 'households' },
            { to: '/modules/beneficiaries/vulnerabilities', label: 'Vulnerabilites', section: 'vulnerabilities' },
            { to: '/modules/beneficiaries/documents', label: 'Documents', section: 'documents' },
            { to: '/modules/beneficiaries/consent', label: 'Consentement', section: 'consent' },
        ];

        if (can(auth, 'beneficiaries', 'create')) {
            beneficiaryLinks.push({ to: '/modules/beneficiaries/create', label: 'Creer', section: 'create' });
        }

        if (can(auth, 'beneficiaries', 'export')) {
            beneficiaryLinks.push({ to: '/modules/beneficiaries/exports', label: 'Exports', section: 'exports' });
        }

        return beneficiaryLinks;
    }

    if (menuKey === 'meal') {
        const mealLinks = [
            { to: '/modules/meal/overview', label: "Vue d'ensemble", section: 'overview' },
            { to: '/modules/meal/records', label: 'Indicateurs', section: 'records' },
            { to: '/modules/meal/achievements', label: 'Realisations', section: 'achievements' },
            { to: '/modules/meal/targets', label: 'Cibles', section: 'targets' },
        ];

        if (can(auth, 'meal', 'create')) {
            mealLinks.push({ to: '/modules/meal/create', label: 'Creer', section: 'create' });
        }

        if (can(auth, 'meal', 'export')) {
            mealLinks.push({ to: '/modules/meal/exports', label: 'Exports', section: 'exports' });
        }

        return mealLinks;
    }

    if (menuKey === 'logistics') {
        const logisticsLinks = [
            { to: '/modules/logistics/overview', label: "Vue d'ensemble", section: 'overview' },
            { to: '/modules/logistics/records', label: 'Entrepots', section: 'records' },
            { to: '/modules/logistics/items', label: 'Articles', section: 'items' },
            { to: '/modules/logistics/movements', label: 'Mouvements', section: 'movements' },
            { to: '/modules/logistics/alerts', label: 'Alertes', section: 'alerts' },
        ];

        if (can(auth, 'logistics', 'create')) {
            logisticsLinks.push({ to: '/modules/logistics/create', label: 'Creer', section: 'create' });
        }

        if (can(auth, 'logistics', 'export')) {
            logisticsLinks.push({ to: '/modules/logistics/exports', label: 'Exports', section: 'exports' });
        }

        return logisticsLinks;
    }

    if (menuKey === 'partnerships') {
        const partnershipLinks = [
            { to: '/modules/partnerships/overview', label: "Vue d'ensemble", section: 'overview' },
            { to: '/modules/partnerships/records', label: 'Acteurs', section: 'records' },
            { to: '/modules/partnerships/contacts', label: 'Contacts', section: 'contacts' },
            { to: '/modules/partnerships/agreements', label: 'Accords', section: 'agreements' },
            { to: '/modules/partnerships/renewals', label: 'Echeances', section: 'renewals' },
            { to: '/modules/partnerships/donors', label: 'Bailleurs', section: 'donors' },
        ];

        if (can(auth, 'partnerships', 'create')) {
            partnershipLinks.push({ to: '/modules/partnerships/create', label: 'Creer', section: 'create' });
        }

        if (can(auth, 'partnerships', 'export')) {
            partnershipLinks.push({ to: '/modules/partnerships/exports', label: 'Exports', section: 'exports' });
        }

        return partnershipLinks;
    }

    if (menuKey === 'communication') {
        const communicationLinks = [
            { to: '/modules/communication/overview', label: "Vue d'ensemble", section: 'overview' },
            { to: '/modules/communication/records', label: 'Messages', section: 'records' },
            { to: '/modules/communication/announcements', label: 'Annonces', section: 'announcements' },
            { to: '/modules/communication/groups', label: 'Groupes', section: 'groups' },
            { to: '/modules/communication/acknowledgements', label: 'Accuses', section: 'acknowledgements' },
        ];

        if (can(auth, 'communication', 'create')) {
            communicationLinks.push({ to: '/modules/communication/create', label: 'Creer', section: 'create' });
        }

        if (can(auth, 'communication', 'export')) {
            communicationLinks.push({ to: '/modules/communication/exports', label: 'Exports', section: 'exports' });
        }

        return communicationLinks;
    }

    if (menuKey === 'audit') {
        const auditLinks = [
            { to: '/modules/audit/overview', label: "Vue d'ensemble", section: 'overview' },
            { to: '/modules/audit/accounts', label: 'Comptes', section: 'accounts' },
            { to: '/modules/audit/access-reviews', label: "Revues d'acces", section: 'access-reviews' },
            { to: '/modules/audit/sessions', label: 'Sessions', section: 'sessions' },
            { to: '/modules/audit/alerts', label: 'Alertes', section: 'alerts' },
            { to: '/modules/audit/policy', label: 'Politique & MFA', section: 'policy' },
            { to: '/modules/audit/login-logs', label: 'Logs connexion', section: 'login-logs' },
            { to: '/modules/audit/action-logs', label: 'Journal actions', section: 'action-logs' },
            { to: '/modules/audit/incidents', label: 'Incidents', section: 'incidents' },
        ];

        if (can(auth, 'audit', 'create')) {
            auditLinks.push({ to: '/modules/audit/create', label: 'Creer', section: 'create' });
        }

        if (can(auth, 'audit', 'export')) {
            auditLinks.push({ to: '/modules/audit/exports', label: 'Exports', section: 'exports' });
        }

        return auditLinks;
    }

    const links = [
        { to: `/modules/${menuKey}/overview`, label: "Vue d'ensemble", section: 'overview' },
        { to: `/modules/${menuKey}/records`, label: 'Registre', section: 'records' },
    ];

    if (can(auth, menuKey, 'create')) {
        links.push({ to: `/modules/${menuKey}/create`, label: 'Creer', section: 'create' });
    }

    if (can(auth, menuKey, 'export')) {
        links.push({ to: `/modules/${menuKey}/exports`, label: 'Exports', section: 'exports' });
    }

    return links;
}

export function groupMenusByDomain(menus = []) {
    const menuByKey = new Map(menus.map((menu) => [menu.key, menu]));

    return navigationDomains
        .map((domain) => ({
            ...domain,
            items: domain.menus.map((menuKey) => menuByKey.get(menuKey)).filter(Boolean),
        }))
        .filter((domain) => domain.items.length > 0);
}
