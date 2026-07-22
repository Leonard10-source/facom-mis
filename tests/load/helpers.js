import http from 'k6/http';
import { check, sleep } from 'k6';

export const baseUrl = __ENV.BASE_URL || 'http://127.0.0.1:8000';
export const username = __ENV.FACOM_TEST_EMAIL || 'superadmin@facom.org';
export const password = __ENV.FACOM_TEST_PASSWORD || 'change-me';

export function csrfToken(html) {
    return html.match(/name="csrf-token" content="([^"]+)"/)?.[1] || '';
}

export function loginSession() {
    const jar = http.cookieJar();
    const landing = http.get(`${baseUrl}/`, { jar });
    const token = csrfToken(landing.body);

    const response = http.post(`${baseUrl}/api/login`, JSON.stringify({ email: username, password }), {
        jar,
        headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
            'X-CSRF-TOKEN': token,
        },
    });

    check(response, {
        'login status is 200': (res) => res.status === 200,
    });

    return { jar, token };
}

export function apiGet(path, session, name = path) {
    const response = http.get(`${baseUrl}${path}`, {
        jar: session.jar,
        headers: {
            Accept: 'application/json',
            'X-CSRF-TOKEN': session.token,
        },
        tags: { name },
    });

    check(response, {
        [`${name} status is 200`]: (res) => res.status === 200,
        [`${name} p95 candidate under 5s`]: (res) => res.timings.duration < 5000,
    });

    sleep(1);
    return response;
}
