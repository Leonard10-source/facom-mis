import { apiGet, loginSession } from './helpers.js';

export const options = {
    scenarios: {
        dashboard_read: {
            executor: 'constant-vus',
            vus: Number(__ENV.VUS || 100),
            duration: __ENV.DURATION || '3m',
        },
    },
    thresholds: {
        http_req_failed: ['rate<0.01'],
        'http_req_duration{name:dashboard}': ['p(95)<3000'],
    },
};

export default function () {
    const session = loginSession();
    apiGet('/api/v1/dashboard', session, 'dashboard');
    apiGet('/api/v1/reports/program-summary', session, 'program-summary');
}
