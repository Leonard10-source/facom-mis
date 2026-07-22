import { describe, expect, it } from 'vitest';
import { createEndpoints, moduleForms, resolveModule } from './endpoints';

describe('module endpoint metadata', () => {
    it('resolves known module metadata', () => {
        expect(resolveModule('beneficiaries')).toMatchObject({ label: 'Beneficiaires', collection: 'beneficiaries' });
    });

    it('creates safe fallback metadata for custom modules', () => {
        expect(resolveModule('custom')).toMatchObject({ endpoint: '/modules/custom/records', collection: 'records' });
    });

    it('defines create endpoint for projects', () => {
        expect(createEndpoints.projects).toBe('/v1/projects');
    });

    it('defines default form fields', () => {
        expect(moduleForms.default.some(([name]) => name === 'title')).toBe(true);
    });
});
