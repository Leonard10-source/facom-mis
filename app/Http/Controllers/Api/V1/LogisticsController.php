<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\Project;
use App\Models\StockItem;
use App\Models\StockMovement;
use App\Models\Warehouse;
use App\Support\AuthorizesMenuAccess;
use App\Support\PaginatesLists;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class LogisticsController extends Controller
{
    use AuthorizesMenuAccess;
    use PaginatesLists;

    public function summary(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'logistics', 'read');

        $warehouseQuery = Warehouse::query()->visibleFor($request->user());
        $itemQuery = StockItem::query()->visibleFor($request->user());
        $movementQuery = StockMovement::query()
            ->whereHas('item', fn ($query) => $query->visibleFor($request->user()));

        $items = (clone $itemQuery)->with('warehouse.location')->get();
        $stockAlerts = $items->filter(fn (StockItem $item) => (float) $item->quantity_on_hand <= (float) $item->minimum_quantity)->values();
        $stockOutItems = $items->filter(fn (StockItem $item) => (float) $item->quantity_on_hand <= 0)->values();

        $warehouses = (clone $warehouseQuery)
            ->with('location')
            ->withCount('items')
            ->latest()
            ->limit(12)
            ->get();

        $byWarehouse = (clone $warehouseQuery)
            ->with('items')
            ->get()
            ->map(fn (Warehouse $warehouse) => [
                'warehouse' => $warehouse->name,
                'items' => $warehouse->items->count(),
                'stock_value_usd' => round((float) $warehouse->items->sum(fn (StockItem $item) => (float) $item->quantity_on_hand * (float) $item->unit_cost), 2),
                'alerts' => $warehouse->items->filter(fn (StockItem $item) => (float) $item->quantity_on_hand <= (float) $item->minimum_quantity)->count(),
            ])
            ->values();

        $byCategory = $items
            ->groupBy(fn (StockItem $item) => $item->category ?: 'Non categorise')
            ->map(fn ($group, $category) => [
                'category' => $category,
                'items' => $group->count(),
                'stock_value_usd' => round((float) $group->sum(fn (StockItem $item) => (float) $item->quantity_on_hand * (float) $item->unit_cost), 2),
            ])
            ->values();

        $recentMovements = (clone $movementQuery)
            ->with(['item.warehouse', 'project'])
            ->latest('movement_date')
            ->limit(12)
            ->get();

        $projects = Project::query()
            ->visibleFor($request->user())
            ->orderBy('title')
            ->get(['id', 'title', 'status', 'location_id']);

        return response()->json([
            'summary' => [
                'warehouses_total' => (clone $warehouseQuery)->count(),
                'items_total' => $items->count(),
                'stock_alerts' => $stockAlerts->count(),
                'stock_out_items' => $stockOutItems->count(),
                'movements_total' => (clone $movementQuery)->count(),
                'stock_value_usd' => round((float) $items->sum(fn (StockItem $item) => (float) $item->quantity_on_hand * (float) $item->unit_cost), 2),
            ],
            'statistics' => [
                'by_warehouse' => $byWarehouse,
                'by_category' => $byCategory,
                'stock_alerts' => $stockAlerts->take(12)->values(),
                'stock_out_items' => $stockOutItems->take(12)->values(),
                'recent_movements' => $recentMovements,
            ],
            'warehouses' => $warehouses,
            'projects' => $projects,
        ]);
    }

    public function indexWarehouses(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'logistics', 'read');

        $query = Warehouse::query()
            ->with('location')
            ->withCount('items')
            ->visibleFor($request->user());

        $this->applyListFilters(
            $query,
            $request,
            ['code', 'name', 'manager_name', 'status'],
            ['created_at', 'name', 'code', 'status'],
            'created_at',
        );

        if (! blank($request->query('status'))) {
            $query->where('status', $request->query('status'));
        }

        $warehouses = $query->paginate($this->listLimit($request));

        return response()->json([
            'warehouses' => $warehouses->items(),
            'pagination' => $this->paginationMeta($warehouses),
            'meta' => $this->paginationMeta($warehouses),
        ]);
    }

    public function showWarehouse(Request $request, Warehouse $warehouse): JsonResponse
    {
        $this->authorizeWarehouse($request, $warehouse, 'read');

        AuditLog::record($request, 'warehouse.view', $warehouse);

        return response()->json([
            'warehouse' => $warehouse->load(['location', 'items' => fn ($query) => $query->latest()->limit(100)])->loadCount('items'),
        ]);
    }

    public function storeWarehouse(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'logistics', 'create');

        $data = $this->warehouseData($request);
        $data['code'] = blank($data['code'] ?? null) ? 'WH-'.now()->format('Ymd').'-'.Str::upper(Str::random(4)) : $data['code'];
        $data['location_id'] = $request->user()->isGlobalAdmin() ? ($data['location_id'] ?? $request->user()->location_id) : $request->user()->location_id;

        $warehouse = Warehouse::query()->create($data);
        AuditLog::record($request, 'warehouse.create', $warehouse);

        return response()->json(['warehouse' => $warehouse->load('location')], 201);
    }

    public function updateWarehouse(Request $request, Warehouse $warehouse): JsonResponse
    {
        $this->authorizeWarehouse($request, $warehouse, 'update');

        $data = $this->warehouseData($request, $warehouse);
        $data['location_id'] = $request->user()->isGlobalAdmin() ? ($data['location_id'] ?? $warehouse->location_id) : $warehouse->location_id;
        $warehouse->update($data);
        AuditLog::record($request, 'warehouse.update', $warehouse);

        return response()->json([
            'warehouse' => $warehouse->refresh()->load(['location', 'items'])->loadCount('items'),
        ]);
    }

    public function destroyWarehouse(Request $request, Warehouse $warehouse): JsonResponse
    {
        $this->authorizeWarehouse($request, $warehouse, 'delete');
        abort_if($warehouse->items()->exists(), 422, 'Impossible de supprimer un entrepot contenant des articles.');

        AuditLog::record($request, 'warehouse.delete', $warehouse);
        $warehouse->delete();

        return response()->json(['message' => 'Entrepot supprime.']);
    }

    public function indexItems(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'logistics', 'read');

        $query = StockItem::query()
            ->with('warehouse.location')
            ->withCount('movements')
            ->visibleFor($request->user());

        $this->applyListFilters(
            $query,
            $request,
            ['sku', 'name', 'category', 'unit'],
            ['created_at', 'name', 'sku', 'quantity_on_hand', 'minimum_quantity'],
            'created_at',
        );

        if (! blank($request->query('warehouse_id'))) {
            $query->where('warehouse_id', $request->query('warehouse_id'));
        }

        if (! blank($request->query('category'))) {
            $query->where('category', $request->query('category'));
        }

        if ($request->boolean('alerts_only')) {
            $query->whereColumn('quantity_on_hand', '<=', 'minimum_quantity');
        }

        if ($request->boolean('stock_out_only')) {
            $query->where('quantity_on_hand', '<=', 0);
        }

        $items = $query->paginate($this->listLimit($request));

        return response()->json([
            'items' => $items->items(),
            'pagination' => $this->paginationMeta($items),
            'meta' => $this->paginationMeta($items),
        ]);
    }

    public function showItem(Request $request, StockItem $item): JsonResponse
    {
        $this->authorizeItem($request, $item, 'read');

        AuditLog::record($request, 'stock_item.view', $item);

        return response()->json([
            'item' => $item->load([
                'warehouse.location',
                'movements' => fn ($query) => $query->with('project')->latest('movement_date')->limit(50),
            ])->loadCount('movements'),
        ]);
    }

    public function storeItem(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'logistics', 'create');

        $data = $this->itemData($request);
        $warehouse = Warehouse::query()->visibleFor($request->user())->findOrFail($data['warehouse_id']);
        $data['quantity_on_hand'] = $data['quantity_on_hand'] ?? 0;
        $data['minimum_quantity'] = $data['minimum_quantity'] ?? 0;
        $data['unit_cost'] = $data['unit_cost'] ?? 0;

        $item = $warehouse->items()->create($data);
        AuditLog::record($request, 'stock_item.create', $item);

        return response()->json(['item' => $item->load('warehouse.location')], 201);
    }

    public function updateItem(Request $request, StockItem $item): JsonResponse
    {
        $this->authorizeItem($request, $item, 'update');

        $data = $this->itemData($request, $item);
        $warehouse = Warehouse::query()->visibleFor($request->user())->findOrFail($data['warehouse_id']);
        unset($data['quantity_on_hand']); // quantity only via movements
        $item->warehouse()->associate($warehouse);
        $item->update($data);
        AuditLog::record($request, 'stock_item.update', $item);

        return response()->json([
            'item' => $item->refresh()->load([
                'warehouse.location',
                'movements' => fn ($query) => $query->with('project')->latest('movement_date')->limit(50),
            ])->loadCount('movements'),
        ]);
    }

    public function destroyItem(Request $request, StockItem $item): JsonResponse
    {
        $this->authorizeItem($request, $item, 'delete');
        abort_if($item->movements()->exists(), 422, 'Impossible de supprimer un article avec historique de mouvements.');

        AuditLog::record($request, 'stock_item.delete', $item);
        $item->delete();

        return response()->json(['message' => 'Article supprime.']);
    }

    public function indexMovements(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'logistics', 'read');

        $query = StockMovement::query()
            ->with(['item.warehouse.location', 'project'])
            ->whereHas('item', fn ($builder) => $builder->visibleFor($request->user()));

        $this->applyListFilters(
            $query,
            $request,
            ['reference', 'notes', 'movement_type'],
            ['created_at', 'movement_date', 'quantity', 'movement_type'],
            'movement_date',
        );

        if (! blank($request->query('movement_type'))) {
            $query->where('movement_type', $request->query('movement_type'));
        }

        if (! blank($request->query('warehouse_id'))) {
            $query->whereHas('item', fn ($builder) => $builder->where('warehouse_id', $request->query('warehouse_id')));
        }

        if (! blank($request->query('stock_item_id'))) {
            $query->where('stock_item_id', $request->query('stock_item_id'));
        }

        $movements = $query->paginate($this->listLimit($request));

        return response()->json([
            'movements' => $movements->items(),
            'pagination' => $this->paginationMeta($movements),
            'meta' => $this->paginationMeta($movements),
        ]);
    }

    public function storeMovement(Request $request, StockItem $item): JsonResponse
    {
        $this->authorizeMenu($request, 'logistics', 'create');
        abort_unless($item->warehouse()->visibleFor($request->user())->exists(), 403, 'Entrepot non autorise.');

        $data = $request->validate([
            'project_id' => ['nullable', 'exists:projects,id'],
            'movement_type' => ['required', Rule::in(['in', 'out', 'adjustment'])],
            'quantity' => ['required', 'numeric', 'min:0.01'],
            'movement_date' => ['required', 'date'],
            'reference' => ['nullable', 'string', 'max:120'],
            'notes' => ['nullable', 'string'],
        ]);

        if (! blank($data['project_id'] ?? null)) {
            abort_unless(
                Project::query()->visibleFor($request->user())->whereKey($data['project_id'])->exists(),
                403,
                'Projet non autorise.',
            );
        }

        abort_if($data['movement_type'] === 'out' && (float) $data['quantity'] > (float) $item->quantity_on_hand, 422, 'La sortie demandee depasse le stock disponible.');

        $movement = $item->movements()->create($data);
        $quantity = (float) $data['quantity'];
        $item->update([
            'quantity_on_hand' => match ($data['movement_type']) {
                'in' => (float) $item->quantity_on_hand + $quantity,
                'out' => max(0, (float) $item->quantity_on_hand - $quantity),
                default => $quantity,
            },
        ]);

        AuditLog::record($request, 'stock_movement.create', $movement);

        return response()->json([
            'movement' => $movement->load(['item.warehouse', 'project']),
            'item' => $item->refresh()->load('warehouse.location'),
        ], 201);
    }

    private function warehouseData(Request $request, ?Warehouse $warehouse = null): array
    {
        return $request->validate([
            'location_id' => ['nullable', 'exists:locations,id'],
            'code' => ['nullable', 'string', 'max:80', Rule::unique('warehouses', 'code')->ignore($warehouse)],
            'name' => ['required', 'string', 'max:180'],
            'manager_name' => ['nullable', 'string', 'max:180'],
            'status' => ['required', Rule::in(['active', 'inactive'])],
        ]);
    }

    private function itemData(Request $request, ?StockItem $item = null): array
    {
        return $request->validate([
            'warehouse_id' => ['required', 'exists:warehouses,id'],
            'sku' => [
                'required',
                'string',
                'max:100',
                Rule::unique('stock_items', 'sku')
                    ->where(fn ($query) => $query->where('warehouse_id', $request->input('warehouse_id', $item?->warehouse_id)))
                    ->ignore($item),
            ],
            'name' => ['required', 'string', 'max:180'],
            'category' => ['nullable', 'string', 'max:120'],
            'unit' => ['required', 'string', 'max:40'],
            'quantity_on_hand' => ['nullable', 'numeric', 'min:0'],
            'minimum_quantity' => ['nullable', 'numeric', 'min:0'],
            'unit_cost' => ['nullable', 'numeric', 'min:0'],
            'currency' => ['required', Rule::in(['USD', 'CDF'])],
        ]);
    }

    private function authorizeWarehouse(Request $request, Warehouse $warehouse, string $ability): void
    {
        $this->authorizeMenu($request, 'logistics', $ability);
        abort_unless(
            Warehouse::query()->visibleFor($request->user())->whereKey($warehouse->id)->exists(),
            403,
            'Entrepot non autorise.',
        );
    }

    private function authorizeItem(Request $request, StockItem $item, string $ability): void
    {
        $this->authorizeMenu($request, 'logistics', $ability);
        abort_unless($item->warehouse()->visibleFor($request->user())->exists(), 403, 'Entrepot non autorise.');
    }
}
