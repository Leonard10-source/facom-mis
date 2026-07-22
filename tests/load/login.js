import { sleep } from 'k6';
import { loginSession } from './helpers.js';

export const options = {
    scenarios: {
        login_smoke: {
            executor: 'constant-vus',
            vus: Number(__ENV.VUS || 50),
            duration: __ENV.DURATION || '2m',
        },
    },
    thresholds: {
        http_req_failed: ['rate<0.01'],
        http_req_duration: ['p(95)<2000'],
    },
};

export default function () {
    loginSession();
    sleep(1);
}
