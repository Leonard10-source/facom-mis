export function can(auth, menuKey, ability = 'read') {
    return auth?.permissions?.[menuKey]?.[ability] === true;
}

export function orderedMenus(menus = []) {
    return [...menus].sort((left, right) => {
        const leftOrder = Number(left.sort_order);
        const rightOrder = Number(right.sort_order);
        const leftRank = Number.isFinite(leftOrder) ? leftOrder : menus.indexOf(left);
        const rightRank = Number.isFinite(rightOrder) ? rightOrder : menus.indexOf(right);

        return leftRank - rightRank;
    });
}

export function readableMenus(auth) {
    return orderedMenus(auth?.menus || []).filter((menu) => can(auth, menu.key, 'read'));
}

export function buildExportQuery(filters = {}) {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
        if (value !== undefined && value !== null && String(value).trim() !== '') {
            params.set(key, value);
        }
    });

    const query = params.toString();
    return query ? `?${query}` : '';
}

export function recordDate(record) {
    return record.created_at || record.generated_at || record.published_at || record.sent_at || record.starts_at || record.hire_date || record.needed_by || record.entry_date || '';
}

export function recordMatchesFilters(record, filters = {}) {
    const search = (filters.search || '').toLowerCase().trim();
    const text = JSON.stringify(record || {}).toLowerCase();
    const recordProject = String(record.project_id || record.project?.id || '');
    const recordLocation = String(record.location_id || record.location?.id || '');
    const date = String(recordDate(record)).slice(0, 10);

    return (!search || text.includes(search))
        && (!filters.status || record.status === filters.status || record.consent_status === filters.status || record.priority === filters.status || record.severity === filters.status)
        && (!filters.location_id || recordLocation === String(filters.location_id))
        && (!filters.project_id || recordProject === String(filters.project_id))
        && (!filters.date_from || (date && date >= filters.date_from))
        && (!filters.date_to || (date && date <= filters.date_to));
}

export function filterRecords(records = [], filters = {}) {
    return records
        .filter((record) => recordMatchesFilters(record, filters))
        .sort((a, b) => {
            if (!filters.sort_by) return 0;
            const left = String(a[filters.sort_by] ?? '').toLowerCase();
            const right = String(b[filters.sort_by] ?? '').toLowerCase();
            const result = left.localeCompare(right, 'fr');

            return filters.sort_order === 'asc' ? result : -result;
        });
}

export function displayRecordTitle(record = {}) {
    return record.full_name
        || [record.first_name, record.last_name].filter(Boolean).join(' ')
        || record.title
        || record.subject
        || record.summary
        || record.name
        || record.device_name
        || record.period
        || record.code
        || `#${record.id}`;
}
