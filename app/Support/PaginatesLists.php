<?php

namespace App\Support;

use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;

trait PaginatesLists
{
    protected function listLimit(Request $request, int $default = 25, int $max = 100): int
    {
        $limit = (int) $request->query('per_page', $request->query('limit', $default));

        return max(1, min($limit, $max));
    }

    protected function paginationMeta(LengthAwarePaginator $paginator): array
    {
        return [
            'page' => $paginator->currentPage(),
            'current_page' => $paginator->currentPage(),
            'last_page' => $paginator->lastPage(),
            'per_page' => $paginator->perPage(),
            'total' => $paginator->total(),
            'from' => $paginator->firstItem(),
            'to' => $paginator->lastItem(),
        ];
    }

    /**
     * @param  list<string>  $searchColumns
     * @param  list<string>  $sortable
     */
    protected function applyListFilters(
        Builder $query,
        Request $request,
        array $searchColumns = [],
        array $sortable = ['created_at', 'updated_at', 'status'],
        string $defaultSort = 'created_at',
    ): Builder {
        $search = trim((string) $request->query('search', ''));
        if ($search !== '' && $searchColumns !== []) {
            $query->where(function (Builder $builder) use ($search, $searchColumns): void {
                foreach ($searchColumns as $column) {
                    $builder->orWhere($column, 'like', '%'.$search.'%');
                }
            });
        }

        $status = $request->query('status');
        if (! blank($status)) {
            $fillable = $query->getModel()->getFillable();
            $hasStatus = in_array('status', $fillable, true);
            $hasWorkflow = in_array('workflow_status', $fillable, true);

            if ($hasStatus || $hasWorkflow) {
                $query->where(function (Builder $builder) use ($status, $hasStatus, $hasWorkflow): void {
                    if ($hasStatus) {
                        $builder->where('status', $status);
                    }
                    if ($hasWorkflow) {
                        $method = $hasStatus ? 'orWhere' : 'where';
                        $builder->{$method}('workflow_status', $status);
                    }
                });
            }
        }

        $fillable = $query->getModel()->getFillable();

        if (! blank($request->query('location_id')) && in_array('location_id', $fillable, true)) {
            $query->where('location_id', $request->query('location_id'));
        }

        if (! blank($request->query('project_id')) && in_array('project_id', $fillable, true)) {
            $query->where('project_id', $request->query('project_id'));
        }

        $dateFrom = $request->query('date_from');
        $dateTo = $request->query('date_to');

        if (! blank($dateFrom)) {
            $query->whereDate('created_at', '>=', $dateFrom);
        }

        if (! blank($dateTo)) {
            $query->whereDate('created_at', '<=', $dateTo);
        }

        $sortBy = (string) $request->query('sort_by', $defaultSort);
        $sortOrder = strtolower((string) $request->query('sort_order', 'desc')) === 'asc' ? 'asc' : 'desc';

        if (! in_array($sortBy, $sortable, true)) {
            $sortBy = $defaultSort;
        }

        return $query->orderBy($sortBy, $sortOrder);
    }
}
