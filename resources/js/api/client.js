export class ApiError extends Error {
    constructor(message, { status = 0, errors = {}, payload = null } = {}) {
        super(message);
        this.name = 'ApiError';
        this.status = status;
        this.errors = errors;
        this.payload = payload;
    }
}

export function getCsrfToken() {
    return document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') ?? '';
}

export function setCsrfToken(token) {
    const meta = document.querySelector('meta[name="csrf-token"]');
    if (meta && token) meta.setAttribute('content', token);
}

function apiUrl(path) {
    if (path.startsWith('http')) return path;
    return `/api${path.startsWith('/') ? path : `/${path}`}`;
}

async function parseResponse(response) {
    const contentType = response.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) return null;

    return response.json().catch(() => null);
}

export async function api(path, options = {}, retried = false) {
    const isForm = options.body instanceof FormData;
    const headers = {
        Accept: 'application/json',
        'X-CSRF-TOKEN': getCsrfToken(),
        ...(isForm ? {} : { 'Content-Type': 'application/json' }),
        ...(options.headers || {}),
    };

    const response = await fetch(apiUrl(path), {
        credentials: 'same-origin',
        ...options,
        headers,
        body: isForm || typeof options.body === 'string' ? options.body : options.body ? JSON.stringify(options.body) : undefined,
    });

    const payload = await parseResponse(response);
    if (payload?.csrf_token) setCsrfToken(payload.csrf_token);

    if (!response.ok) {
        if (response.status === 419 && !retried) {
            await api('/me', {}, true);
            return api(path, options, true);
        }

        if (response.status === 403 && payload?.security_gate && typeof window !== 'undefined') {
            const gate = payload.security_gate;
            const target = gate === 'mfa_setup' || gate === 'password_change' ? '/profile' : '/login';
            if (!window.location.pathname.startsWith('/profile') && !window.location.pathname.startsWith('/login')) {
                window.location.assign(target);
            }
        }

        throw new ApiError(payload?.message || 'Erreur serveur.', {
            status: response.status,
            errors: payload?.errors || {},
            payload,
        });
    }

    return payload;
}

export function apiForm(path, formData, options = {}) {
    return api(path, { ...options, method: options.method || 'POST', body: formData });
}

export function validationSummary(error) {
    if (!(error instanceof ApiError) || !error.errors || Object.keys(error.errors).length === 0) {
        return error?.message || 'Une erreur est survenue.';
    }

    return Object.values(error.errors).flat().join(' ');
}
