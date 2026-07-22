<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Asset;
use App\Models\AssetAssignment;
use App\Models\AssetMaintenance;
use App\Models\AuditLog;
use App\Models\Employee;
use App\Models\Project;
use App\Support\AuthorizesMenuAccess;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class AssetsController extends Controller
{
    use AuthorizesMenuAccess;

    public function summary(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'assets', 'read');

        $assets = Asset::query()->with('location', 'project', 'assignments.employee', 'maintenances')->visibleFor($request->user())->latest()->get();
        $assignments = AssetAssignment::query()->with('asset.location', 'employee', 'project')->whereHas('asset', fn ($query) => $query->visibleFor($request->user()))->latest()->get();
        $maintenances = AssetMaintenance::query()->with('asset.location')->whereHas('asset', fn ($query) => $query->visibleFor($request->user()))->latest()->get();
        $maintenanceDue = $maintenances->filter(fn (AssetMaintenance $maintenance) => $maintenance->status !== 'completed' && $maintenance->next_due_date?->isPast());

        return response()->json([
            'assets' => $assets,
            'assignments' => $assignments,
            'maintenances' => $maintenances,
            'summary' => [
                'assets_total' => $assets->count(),
                'assigned_assets' => $assets->where('status', 'assigned')->count(),
                'current_value' => round((float) $assets->sum('current_value'), 2),
                'maintenance_due' => $maintenanceDue->count(),
            ],
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'assets', 'create');

        $data = $this->assetData($request);

        $data['asset_code'] = 'AST-'.now()->format('Ymd').'-'.Str::upper(Str::random(5));
        $data['location_id'] = $request->user()->isGlobalAdmin() ? ($data['location_id'] ?? $request->user()->location_id) : $request->user()->location_id;
        $data['purchase_value'] = $data['purchase_value'] ?? 0;
        $data['current_value'] = $data['current_value'] ?? $data['purchase_value'];
        $asset = Asset::query()->create($data);
        AuditLog::record($request, 'asset.create', $asset);

        return response()->json(['asset' => $asset->load('location', 'project')], 201);
    }

    public function update(Request $request, Asset $asset): JsonResponse
    {
        $this->authorizeMenu($request, 'assets', 'update');
        abort_unless(Asset::query()->visibleFor($request->user())->whereKey($asset->id)->exists(), 403, 'Actif non autorise.');

        $data = $this->assetData($request);
        $data['location_id'] = $request->user()->isGlobalAdmin() ? ($data['location_id'] ?? $request->user()->location_id) : $request->user()->location_id;
        $data['purchase_value'] = $data['purchase_value'] ?? 0;
        $data['current_value'] = $data['current_value'] ?? $data['purchase_value'];

        abort_if(in_array($data['status'], ['retired', 'lost'], true) && $asset->assignments()->where('status', 'active')->exists(), 422, 'Impossible de retirer ou declarer perdu un actif encore affecte.');

        $asset->update($data);
        AuditLog::record($request, 'asset.update', $asset);

        return response()->json(['asset' => $asset->refresh()->load('location', 'project', 'assignments.employee', 'maintenances')]);
    }

    public function destroy(Request $request, Asset $asset): JsonResponse
    {
        $this->authorizeMenu($request, 'assets', 'delete');
        abort_unless(Asset::query()->visibleFor($request->user())->whereKey($asset->id)->exists(), 403, 'Actif non autorise.');
        abort_if($asset->assignments()->where('status', 'active')->exists(), 422, 'Impossible de supprimer un actif avec une affectation active.');

        $asset->loadCount(['assignments', 'maintenances']);

        if ($asset->assignments_count + $asset->maintenances_count > 0) {
            $asset->update(['status' => 'retired']);
            AuditLog::record($request, 'asset.archive', $asset);

            return response()->json([
                'action' => 'archived',
                'message' => 'Actif archive afin de conserver son historique.',
                'asset' => $asset->refresh()->load('location', 'project'),
            ]);
        }

        AuditLog::record($request, 'asset.delete', $asset);
        $asset->delete();

        return response()->json(['action' => 'deleted', 'message' => 'Actif supprime avec succes.']);
    }

    public function storeAssignment(Request $request, Asset $asset): JsonResponse
    {
        $this->authorizeMenu($request, 'assets', 'create');
        abort_unless(Asset::query()->visibleFor($request->user())->whereKey($asset->id)->exists(), 403, 'Actif non autorise.');

        $data = $this->assetAssignmentData($request);
        $this->validateAssetAssignmentActors($request, $data);
        abort_if($data['status'] === 'active' && $asset->assignments()->where('status', 'active')->exists(), 422, 'Cet actif possede deja une affectation active.');
        abort_if(in_array($asset->status, ['retired', 'lost'], true), 422, 'Impossible d affecter un actif retire ou perdu.');

        $assignment = $asset->assignments()->create($data);
        $asset->update(['status' => $data['status'] === 'active' ? 'assigned' : 'available']);
        AuditLog::record($request, 'asset_assignment.create', $assignment);

        return response()->json(['assignment' => $assignment->load('asset', 'employee', 'project')], 201);
    }

    public function updateAssignment(Request $request, AssetAssignment $assignment): JsonResponse
    {
        $this->authorizeMenu($request, 'assets', 'update');
        abort_unless($assignment->asset()->visibleFor($request->user())->exists(), 403, 'Affectation non autorisee.');

        $data = $this->assetAssignmentData($request);
        $this->validateAssetAssignmentActors($request, $data);
        abort_if($data['status'] === 'active' && $assignment->asset->assignments()->where('status', 'active')->whereKeyNot($assignment->id)->exists(), 422, 'Cet actif possede deja une autre affectation active.');

        $assignment->update($data);
        $this->syncAssetStatusFromAssignments($assignment->asset);
        AuditLog::record($request, 'asset_assignment.update', $assignment);

        return response()->json(['assignment' => $assignment->refresh()->load('asset', 'employee', 'project')]);
    }

    public function storeMaintenance(Request $request, Asset $asset): JsonResponse
    {
        $this->authorizeMenu($request, 'assets', 'update');
        abort_unless(Asset::query()->visibleFor($request->user())->whereKey($asset->id)->exists(), 403, 'Actif non autorise.');

        $data = $this->assetMaintenanceData($request);

        $data['cost_amount'] = $data['cost_amount'] ?? 0;
        $maintenance = $asset->maintenances()->create($data);
        $asset->update(['status' => $data['status'] === 'planned' ? 'maintenance' : $asset->status]);
        AuditLog::record($request, 'asset_maintenance.create', $maintenance);

        return response()->json(['maintenance' => $maintenance->load('asset')], 201);
    }

    public function updateMaintenance(Request $request, AssetMaintenance $maintenance): JsonResponse
    {
        $this->authorizeMenu($request, 'assets', 'update');
        abort_unless($maintenance->asset()->visibleFor($request->user())->exists(), 403, 'Maintenance non autorisee.');

        $data = $this->assetMaintenanceData($request);
        $data['cost_amount'] = $data['cost_amount'] ?? 0;

        $maintenance->update($data);
        $this->syncAssetStatusFromAssignments($maintenance->asset);
        if ($data['status'] === 'planned') {
            $maintenance->asset->update(['status' => 'maintenance']);
        }
        AuditLog::record($request, 'asset_maintenance.update', $maintenance);

        return response()->json(['maintenance' => $maintenance->refresh()->load('asset')]);
    }

    private function assetData(Request $request): array
    {
        return $request->validate([
            'location_id' => ['nullable', 'exists:locations,id'],
            'project_id' => ['nullable', 'exists:projects,id'],
            'name' => ['required', 'string', 'max:180'],
            'category' => ['nullable', 'string', 'max:120'],
            'serial_number' => ['nullable', 'string', 'max:140'],
            'purchase_date' => ['nullable', 'date'],
            'purchase_value' => ['nullable', 'numeric', 'min:0'],
            'current_value' => ['nullable', 'numeric', 'min:0'],
            'currency' => ['required', Rule::in(['USD', 'CDF'])],
            'condition' => ['required', Rule::in(['new', 'good', 'fair', 'poor', 'damaged'])],
            'status' => ['required', Rule::in(['available', 'assigned', 'maintenance', 'retired', 'lost'])],
        ]);
    }

    private function assetAssignmentData(Request $request): array
    {
        return $request->validate([
            'employee_id' => ['nullable', 'exists:employees,id'],
            'project_id' => ['nullable', 'exists:projects,id'],
            'assigned_at' => ['required', 'date'],
            'returned_at' => ['nullable', 'date', 'after_or_equal:assigned_at'],
            'assigned_to_name' => ['nullable', 'string', 'max:180'],
            'notes' => ['nullable', 'string'],
            'status' => ['required', Rule::in(['active', 'returned', 'transferred'])],
        ]);
    }

    private function assetMaintenanceData(Request $request): array
    {
        return $request->validate([
            'maintenance_date' => ['required', 'date'],
            'maintenance_type' => ['required', 'string', 'max:100'],
            'provider' => ['nullable', 'string', 'max:180'],
            'cost_amount' => ['nullable', 'numeric', 'min:0'],
            'currency' => ['required', Rule::in(['USD', 'CDF'])],
            'description' => ['nullable', 'string'],
            'next_due_date' => ['nullable', 'date', 'after_or_equal:maintenance_date'],
            'status' => ['required', Rule::in(['planned', 'completed', 'cancelled'])],
        ]);
    }

    private function validateAssetAssignmentActors(Request $request, array $data): void
    {
        if (! blank($data['employee_id'] ?? null)) {
            Employee::query()->visibleFor($request->user())->findOrFail($data['employee_id']);
        }

        if (! blank($data['project_id'] ?? null)) {
            Project::query()->visibleFor($request->user())->findOrFail($data['project_id']);
        }
    }

    private function syncAssetStatusFromAssignments(Asset $asset): void
    {
        $asset->refresh();

        if (in_array($asset->status, ['retired', 'lost'], true)) {
            return;
        }

        if ($asset->assignments()->where('status', 'active')->exists()) {
            $asset->update(['status' => 'assigned']);

            return;
        }

        if ($asset->maintenances()->where('status', 'planned')->exists()) {
            $asset->update(['status' => 'maintenance']);

            return;
        }

        $asset->update(['status' => 'available']);
    }
}
