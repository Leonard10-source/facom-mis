<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\PurchaseOrder;
use App\Models\PurchaseRequest;
use App\Models\PurchaseRequestLine;
use App\Models\Supplier;
use App\Support\AuthorizesMenuAccess;
use App\Support\AssertsVisibleRelations;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class ProcurementController extends Controller
{
    use AuthorizesMenuAccess;
    use AssertsVisibleRelations;

    public function summary(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'procurement', 'read');

        $suppliers = Supplier::query()->with('location')->visibleFor($request->user())->latest()->get();
        $requests = PurchaseRequest::query()->with('project', 'location', 'lines', 'orders.supplier')->visibleFor($request->user())->latest()->get();
        $orders = PurchaseOrder::query()->with('request.location', 'supplier')->whereHas('request', fn ($query) => $query->visibleFor($request->user()))->latest()->get();
        $pendingRequests = $requests->where('workflow_status', 'submitted')->values();
        $approvedWithoutOrder = $requests
            ->filter(fn (PurchaseRequest $purchaseRequest) => $purchaseRequest->workflow_status === 'approved' && $purchaseRequest->orders->isEmpty())
            ->values();
        $overdueRequests = $requests
            ->filter(fn (PurchaseRequest $purchaseRequest) => $purchaseRequest->needed_by && $purchaseRequest->needed_by->isPast() && ! in_array($purchaseRequest->status, ['ordered', 'closed', 'rejected'], true))
            ->values();
        $ordersByStatus = $orders
            ->groupBy('delivery_status')
            ->map(fn ($group, $status) => ['status' => $status, 'total' => $group->count(), 'amount' => round((float) $group->sum('total_amount'), 2)])
            ->values();
        $requestsByProject = $requests
            ->groupBy(fn (PurchaseRequest $purchaseRequest) => $purchaseRequest->project?->title ?: 'Sans projet')
            ->map(fn ($group, $project) => ['project' => $project, 'total' => $group->count(), 'estimated_amount' => round((float) $group->sum('estimated_amount'), 2)])
            ->values();

        return response()->json([
            'suppliers' => $suppliers,
            'requests' => $requests,
            'orders' => $orders,
            'summary' => [
                'suppliers_total' => $suppliers->count(),
                'requests_total' => $requests->count(),
                'pending_requests' => $pendingRequests->count(),
                'approved_requests' => $requests->where('workflow_status', 'approved')->count(),
                'approved_without_order' => $approvedWithoutOrder->count(),
                'overdue_requests' => $overdueRequests->count(),
                'blocked_suppliers' => $suppliers->where('status', 'blocked')->count(),
                'orders_total_amount' => round((float) $orders->sum('total_amount'), 2),
            ],
            'statistics' => [
                'orders_by_status' => $ordersByStatus,
                'requests_by_project' => $requestsByProject,
                'approved_without_order' => $approvedWithoutOrder,
                'overdue_requests' => $overdueRequests,
            ],
        ]);
    }

    public function storeSupplier(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'procurement', 'create');

        $data = $request->validate([
            'location_id' => ['nullable', 'exists:locations,id'],
            'name' => ['required', 'string', 'max:180'],
            'category' => ['nullable', 'string', 'max:120'],
            'contact_name' => ['nullable', 'string', 'max:180'],
            'email' => ['nullable', 'email', 'max:191'],
            'phone' => ['nullable', 'string', 'max:80'],
            'tax_number' => ['nullable', 'string', 'max:120'],
            'status' => ['required', Rule::in(['active', 'inactive', 'blocked'])],
        ]);

        $data['supplier_code'] = 'SUP-'.now()->format('Ymd').'-'.Str::upper(Str::random(5));
        $data['location_id'] = $request->user()->isGlobalAdmin() ? ($data['location_id'] ?? $request->user()->location_id) : $request->user()->location_id;
        $supplier = Supplier::query()->create($data);
        AuditLog::record($request, 'supplier.create', $supplier);

        return response()->json(['supplier' => $supplier->load('location')], 201);
    }

    public function storePurchaseRequest(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'procurement', 'create');

        $data = $request->validate([
            'project_id' => ['nullable', 'exists:projects,id'],
            'location_id' => ['nullable', 'exists:locations,id'],
            'title' => ['required', 'string', 'max:220'],
            'justification' => ['nullable', 'string'],
            'estimated_amount' => ['nullable', 'numeric', 'min:0'],
            'currency' => ['required', Rule::in(['USD', 'CDF'])],
            'needed_by' => ['nullable', 'date'],
            'status' => ['nullable', Rule::in(['draft', 'submitted'])],
            'workflow_status' => ['nullable', Rule::in(['draft', 'submitted'])],
        ]);

        $this->assertVisibleProject($request->user(), isset($data['project_id']) ? (int) $data['project_id'] : null);
        $data = $this->constrainStatus($data, 'status', 'draft', ['draft', 'submitted']);
        $data = $this->constrainWorkflowStatus($data);

        $data['request_number'] = 'PR-'.now()->format('Ymd').'-'.Str::upper(Str::random(5));
        $data['location_id'] = $request->user()->isGlobalAdmin() ? ($data['location_id'] ?? $request->user()->location_id) : $request->user()->location_id;
        $data['estimated_amount'] = $data['estimated_amount'] ?? 0;
        $purchaseRequest = PurchaseRequest::query()->create($data);
        AuditLog::record($request, 'purchase_request.create', $purchaseRequest);

        return response()->json(['request' => $purchaseRequest->load('project', 'location')], 201);
    }

    public function storePurchaseRequestLine(Request $request, PurchaseRequest $purchaseRequest): JsonResponse
    {
        $this->authorizeMenu($request, 'procurement', 'create');
        abort_unless(PurchaseRequest::query()->visibleFor($request->user())->whereKey($purchaseRequest->id)->exists(), 403, 'Demande non autorisee.');

        $data = $request->validate([
            'item_description' => ['required', 'string', 'max:220'],
            'quantity' => ['required', 'numeric', 'min:0.01'],
            'unit' => ['required', 'string', 'max:40'],
            'estimated_unit_cost' => ['nullable', 'numeric', 'min:0'],
            'budget_line' => ['nullable', 'string', 'max:120'],
        ]);

        $data['estimated_unit_cost'] = $data['estimated_unit_cost'] ?? 0;
        $line = $purchaseRequest->lines()->create($data);
        $purchaseRequest->update([
            'estimated_amount' => $purchaseRequest->lines()->get()->sum(fn (PurchaseRequestLine $line) => (float) $line->quantity * (float) $line->estimated_unit_cost),
        ]);
        AuditLog::record($request, 'purchase_request_line.create', $line);

        return response()->json(['line' => $line], 201);
    }

    public function storePurchaseOrder(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'procurement', 'approve');

        $data = $request->validate([
            'purchase_request_id' => ['required', 'exists:purchase_requests,id'],
            'supplier_id' => ['nullable', 'exists:suppliers,id'],
            'order_date' => ['nullable', 'date'],
            'total_amount' => ['nullable', 'numeric', 'min:0'],
            'currency' => ['required', Rule::in(['USD', 'CDF'])],
            'delivery_status' => ['required', Rule::in(['pending', 'partial', 'delivered', 'cancelled'])],
            'workflow_status' => ['required', Rule::in(['draft', 'submitted', 'validated', 'approved', 'rejected', 'archived'])],
            'notes' => ['nullable', 'string'],
        ]);

        $purchaseRequest = PurchaseRequest::query()->with('lines')->visibleFor($request->user())->findOrFail($data['purchase_request_id']);
        abort_if($purchaseRequest->workflow_status !== 'approved', 422, 'La demande doit etre approuvee avant creation de commande.');
        abort_if($purchaseRequest->lines->isEmpty(), 422, 'Ajoutez au moins une ligne avant creation de commande.');
        if (! blank($data['supplier_id'] ?? null)) {
            Supplier::query()->visibleFor($request->user())->findOrFail($data['supplier_id']);
        }

        $data['order_number'] = 'PO-'.now()->format('Ymd').'-'.Str::upper(Str::random(5));
        $data['total_amount'] = $data['total_amount'] ?? 0;
        $order = PurchaseOrder::query()->create($data);
        AuditLog::record($request, 'purchase_order.create', $order);

        return response()->json(['order' => $order->load('request', 'supplier')], 201);
    }
}
