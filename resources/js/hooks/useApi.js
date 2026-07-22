import { useEffect, useState } from 'react';
import { api, validationSummary } from '../api/client';

export function useApi(path, { enabled = true, initialData = null } = {}) {
    const [data, setData] = useState(initialData);
    const [error, setError] = useState(null);
    const [loading, setLoading] = useState(Boolean(enabled && path));

    useEffect(() => {
        if (!enabled || !path) return undefined;

        const controller = new AbortController();
        setLoading(true);
        setError(null);

        api(path, { signal: controller.signal })
            .then(setData)
            .catch((requestError) => {
                if (requestError.name !== 'AbortError') setError(requestError);
            })
            .finally(() => {
                if (!controller.signal.aborted) setLoading(false);
            });

        return () => controller.abort();
    }, [path, enabled]);

    return {
        data,
        error,
        errorMessage: error ? validationSummary(error) : '',
        loading,
        setData,
    };
}
