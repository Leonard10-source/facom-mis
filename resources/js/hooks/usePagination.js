import { useMemo, useState } from 'react';

export function usePagination(items = [], perPage = 25) {
    const [page, setPage] = useState(1);

    const total = items.length;
    const lastPage = Math.max(1, Math.ceil(total / perPage));
    const currentPage = Math.min(page, lastPage);

    const pageItems = useMemo(() => {
        const start = (currentPage - 1) * perPage;
        return items.slice(start, start + perPage);
    }, [items, currentPage, perPage]);

    return {
        page: currentPage,
        pageItems,
        perPage,
        setPage,
        total,
        lastPage,
    };
}
