import { apiGet, loginSession } from './helpers.js';

export const options = {
    scenarios: {
        list_mix: {
            executor: 'constant-vus',
            vus: Number(__ENV.VUS || 100),
            duration: __ENV.DURATION || '3m',
        },
    },
    thresholds: {
        http_req_failed: ['rate<0.01'],
        'http_req_duration{name:beneficiaries}': ['p(95)<3000'],
        'http_req_duration{name:projects}': ['p(95)<3000'],
    },
};

export default function () {
    const session = loginSession();
    apiGet('/api/v1/beneficiaries?per_page=25', session, 'beneficiaries');
    apiGet('/api/v1/projects?per_page=25', session, 'projects');
    apiGet('/api/v1/meal/indicators?per_page=25', session, 'meal');
}
