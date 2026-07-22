import { displayRecordTitle } from './permissions';

function codeOf(record) {
    return record.employee_code
        || record.unique_code
        || record.asset_code
        || record.risk_code
        || record.request_number
        || record.case_number
        || record.reference
        || record.code
        || record.device_uuid
        || '—';
}

function statusOf(record) {
    return record.workflow_status || record.status || record.consent_status || record.priority || '—';
}

function statusTone(value) {
    const text = String(value || '').toLowerCase();
    if (['active', 'approved', 'validated', 'published', 'present', 'success'].some((token) => text.includes(token))) return 'success';
    if (['rejected', 'blocked', 'inactive', 'failed', 'critical', 'emergency', 'cancelled'].some((token) => text.includes(token))) return 'danger';
    if (['pending', 'draft', 'submitted', 'open', 'warning'].some((token) => text.includes(token))) return 'warning';
    return 'soft';
}

function cell(value, fallback = '—') {
    if (value === null || value === undefined || value === '') return fallback;
    return String(value);
}

const schemas = {
    hr: [
        {
            key: 'identity',
            label: 'Employe',
            width: '1.4fr',
            render: (item) => (
                <span className="identity-cell">
                    <b>{(displayRecordTitle(item) || 'E').slice(0, 2).toUpperCase()}</b>
                    <strong>{displayRecordTitle(item)}</strong>
                </span>
            ),
        },
        { key: 'code', label: 'Code', width: '0.8fr', render: (item) => cell(item.employee_code || codeOf(item)) },
        { key: 'email', label: 'Email', width: '1.2fr', render: (item) => cell(item.email) },
        { key: 'job', label: 'Fonction', width: '1fr', render: (item) => cell(item.job_title) },
        { key: 'department', label: 'Departement', width: '1fr', render: (item) => cell(item.department) },
        { key: 'location', label: 'Localisation', width: '1fr', render: (item) => cell(item.location?.name, 'Global') },
        {
            key: 'status',
            label: 'Statut',
            width: '0.8fr',
            render: (item) => <i className={`status-pill ${statusTone(statusOf(item))}`}>{statusOf(item)}</i>,
        },
    ],
    beneficiaries: [
        {
            key: 'identity',
            label: 'Beneficiaire',
            width: '1.4fr',
            render: (item) => (
                <span className="identity-cell">
                    <b>{(displayRecordTitle(item) || 'B').slice(0, 2).toUpperCase()}</b>
                    <strong>{displayRecordTitle(item)}</strong>
                </span>
            ),
        },
        { key: 'code', label: 'Code', width: '0.9fr', render: (item) => cell(codeOf(item)) },
        { key: 'category', label: 'Categorie', width: '0.9fr', render: (item) => cell(item.category) },
        { key: 'project', label: 'Projet', width: '1.1fr', render: (item) => cell(item.project?.title) },
        { key: 'location', label: 'Localisation', width: '1fr', render: (item) => cell(item.location?.name, 'Global') },
        {
            key: 'status',
            label: 'Statut',
            width: '0.8fr',
            render: (item) => <i className={`status-pill ${statusTone(statusOf(item))}`}>{statusOf(item)}</i>,
        },
    ],
    projects: [
        { key: 'title', label: 'Projet', width: '1.5fr', render: (item) => <strong>{displayRecordTitle(item)}</strong> },
        { key: 'code', label: 'Code', width: '0.8fr', render: (item) => cell(codeOf(item)) },
        { key: 'progress', label: 'Progression', width: '0.8fr', render: (item) => `${cell(item.progress, '0')}%` },
        { key: 'budget', label: 'Budget', width: '0.9fr', render: (item) => cell(item.planned_budget) },
        { key: 'location', label: 'Localisation', width: '1fr', render: (item) => cell(item.location?.name, 'Global') },
        {
            key: 'status',
            label: 'Statut',
            width: '0.8fr',
            render: (item) => <i className={`status-pill ${statusTone(statusOf(item))}`}>{statusOf(item)}</i>,
        },
    ],
    default: [
        { key: 'title', label: 'Libelle', width: '1.5fr', render: (item) => <strong>{displayRecordTitle(item)}</strong> },
        { key: 'code', label: 'Reference', width: '1fr', render: (item) => cell(codeOf(item)) },
        { key: 'location', label: 'Localisation', width: '1fr', render: (item) => cell(item.location?.name, 'Global') },
        { key: 'project', label: 'Projet', width: '1.1fr', render: (item) => cell(item.project?.title) },
        {
            key: 'status',
            label: 'Statut',
            width: '0.8fr',
            render: (item) => <i className={`status-pill ${statusTone(statusOf(item))}`}>{statusOf(item)}</i>,
        },
    ],
};

export function resolveRecordColumns(menuKey) {
    return schemas[menuKey] || schemas.default;
}
