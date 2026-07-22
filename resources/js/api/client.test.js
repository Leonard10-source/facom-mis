import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, api, getCsrfToken, setCsrfToken, validationSummary } from './client';

function jsonResponse(payload, status = 200) {
    return new Response(JSON.stringify(payload), {
        status,
        headers: { 'content-type': 'application/json' },
    });
}

describe('api client', () => {
    beforeEach(() => {
        setCsrfToken('test-token');
        globalThis.fetch = vi.fn();
    });

    it('reads csrf token from meta tag', () => {
        expect(getCsrfToken()).toBe('test-token');
    });

    it('updates csrf token from response payload', async () => {
        fetch.mockResolvedValueOnce(jsonResponse({ ok: true, csrf_token: 'next-token' }));
        await api('/me');
        expect(getCsrfToken()).toBe('next-token');
    });

    it('prefixes local paths with api namespace', async () => {
        fetch.mockResolvedValueOnce(jsonResponse({ ok: true }));
        await api('/v1/dashboard');
        expect(fetch.mock.calls[0][0]).toBe('/api/v1/dashboard');
    });

    it('serializes json bodies', async () => {
        fetch.mockResolvedValueOnce(jsonResponse({ ok: true }));
        await api('/login', { method: 'POST', body: { email: 'a@b.test' } });
        expect(fetch.mock.calls[0][1].body).toBe(JSON.stringify({ email: 'a@b.test' }));
    });

    it('throws ApiError with status and validation errors', async () => {
        fetch.mockResolvedValueOnce(jsonResponse({ message: 'Invalid', errors: { email: ['Required'] } }, 422));
        await expect(api('/login')).rejects.toMatchObject({ name: 'ApiError', status: 422 });
    });

    it('formats validation errors', () => {
        const error = new ApiError('Invalid', { errors: { email: ['Required'], password: ['Weak'] } });
        expect(validationSummary(error)).toBe('Required Weak');
    });
});
