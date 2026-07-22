import { useEffect, useState } from 'react';

const warningDelay = 4 * 60 * 1000;
const logoutDelay = 5 * 60 * 1000;

export function useInactivityGuard(onLogout) {
    const [warning, setWarning] = useState(false);

    useEffect(() => {
        let warningTimer;
        let logoutTimer;

        function reset() {
            clearTimeout(warningTimer);
            clearTimeout(logoutTimer);
            setWarning(false);
            warningTimer = window.setTimeout(() => setWarning(true), warningDelay);
            logoutTimer = window.setTimeout(onLogout, logoutDelay);
        }

        ['mousemove', 'keydown', 'click', 'scroll', 'touchstart'].forEach((event) => window.addEventListener(event, reset));
        reset();

        return () => {
            clearTimeout(warningTimer);
            clearTimeout(logoutTimer);
            ['mousemove', 'keydown', 'click', 'scroll', 'touchstart'].forEach((event) => window.removeEventListener(event, reset));
        };
    }, [onLogout]);

    return warning;
}
