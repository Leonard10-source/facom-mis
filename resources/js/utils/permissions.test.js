import { describe, expect, it } from 'vitest';
import { buildExportQuery, can, displayRecordTitle, filterRecords, orderedMenus, readableMenus, recordMatchesFilters } from './permissions';

const auth = {
    menus: [{ key: 'projects' }, { key: 'finance' }],
    permissions: {
        projects: { read: true, create: false, export: true },
        finance: { read: false },
    },
};

describe('permissions helpers', () => {
    it('returns true for granted ability', () => {
        expect(can(auth, 'projects', 'read')).toBe(true);
    });

    it('returns false for missing ability', () => {
        expect(can(auth, 'projects', 'delete')).toBe(false);
    });

    it('returns false for missing module', () => {
        expect(can(auth, 'hr', 'read')).toBe(false);
    });

    it('filters readable menus', () => {
        expect(readableMenus(auth)).toEqual([{ key: 'projects' }]);
    });

    it('keeps backend menu sort order', () => {
        const menus = [
            { key: 'finance', sort_order: 6 },
            { key: 'dashboard', sort_order: 0 },
            { key: 'hr', sort_order: 2 },
        ];

        expect(orderedMenus(menus).map((menu) => menu.key)).toEqual(['dashboard', 'hr', 'finance']);
    });

    it('builds export query from filled filters', () => {
        expect(buildExportQuery({ search: 'facom', status: '', page: 2 })).toBe('?search=facom&page=2');
    });

    it('returns empty export query for empty filters', () => {
        expect(buildExportQuery({ search: '', status: null })).toBe('');
    });

    it('matches records by search text', () => {
        expect(recordMatchesFilters({ title: 'Projet Eau' }, { search: 'eau' })).toBe(true);
    });

    it('rejects records outside selected location', () => {
        expect(recordMatchesFilters({ location_id: 2 }, { location_id: 3 })).toBe(false);
    });

    it('filters and sorts records', () => {
        const records = [{ title: 'B', status: 'active' }, { title: 'A', status: 'archived' }];
        expect(filterRecords(records, { sort_by: 'title', sort_order: 'asc' }).map((item) => item.title)).toEqual(['A', 'B']);
    });

    it('uses the best display title available', () => {
        expect(displayRecordTitle({ first_name: 'Ada', last_name: 'Lovelace' })).toBe('Ada Lovelace');
    });
});
