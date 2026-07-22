<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\Beneficiary;
use App\Models\GisFeature;
use App\Models\Indicator;
use App\Models\MobileDevice;
use App\Models\OfflineDataPackage;
use App\Models\Project;
use App\Models\SyncLog;
use App\Models\TrainingSession;
use App\Support\AuthorizesMenuAccess;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class MobileController extends Controller
{
    use AuthorizesMenuAccess;

    public function summary(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'mobile', 'read');

        $devices = MobileDevice::query()->with('user', 'location')->visibleFor($request->user())->latest()->get();
        $packages = OfflineDataPackage::query()->with('location')->visibleFor($request->user())->latest()->get();
        $syncLogs = SyncLog::query()->with('device', 'user', 'location')->visibleFor($request->user())->latest()->limit(100)->get();

        return response()->json([
            'devices' => $devices,
            'packages' => $packages,
            'sync_logs' => $syncLogs,
            'summary' => [
                'devices_total' => $devices->count(),
                'active_devices' => $devices->where('status', 'active')->count(),
                'packages_ready' => $packages->where('status', 'ready')->count(),
                'sync_failures' => $syncLogs->where('status', 'failed')->count(),
                'conflicts_total' => $syncLogs->sum('conflicts_count'),
            ],
        ]);
    }

    public function registerDevice(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'mobile', 'create');

        $data = $request->validate([
            'device_uuid' => ['required', 'string', 'max:160'],
            'device_name' => ['required', 'string', 'max:180'],
            'platform' => ['nullable', 'string', 'max:60'],
            'app_version' => ['nullable', 'string', 'max:60'],
            'location_id' => ['nullable', 'exists:locations,id'],
        ]);

        $existing = MobileDevice::query()->where('device_uuid', $data['device_uuid'])->first();
        abort_if(
            $existing && (int) $existing->user_id !== (int) $request->user()->id && $request->user()->role !== 'Super Admin',
            403,
            'Cet appareil est deja enregistre par un autre utilisateur.',
        );

        $data['user_id'] = $request->user()->id;
        $data['location_id'] = $request->user()->isGlobalAdmin() ? ($data['location_id'] ?? $request->user()->location_id) : $request->user()->location_id;
        $data['last_seen_at'] = now();
        $data['status'] = $existing?->status === 'blocked' ? 'blocked' : 'active';

        $device = MobileDevice::query()->updateOrCreate(
            ['device_uuid' => $data['device_uuid']],
            $data,
        );
        AuditLog::record($request, 'mobile_device.register', $device);

        return response()->json(['device' => $device->load('user', 'location')], 201);
    }

    public function storeOfflinePackage(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'mobile', 'create');

        $data = $request->validate([
            'module_key' => ['required', 'string', 'max:80'],
            'location_id' => ['nullable', 'exists:locations,id'],
        ]);

        $locationId = $request->user()->isGlobalAdmin() ? ($data['location_id'] ?? $request->user()->location_id) : $request->user()->location_id;
        $payload = $this->offlinePayload($request, $data['module_key']);

        $package = OfflineDataPackage::query()->create([
            'location_id' => $locationId,
            'package_key' => 'OFF-'.now()->format('YmdHis').'-'.Str::upper(Str::random(4)),
            'module_key' => $data['module_key'],
            'payload' => $payload,
            'records_count' => collect($payload)->flatten(1)->count(),
            'generated_at' => now(),
            'status' => 'ready',
        ]);
        AuditLog::record($request, 'offline_package.create', $package);

        return response()->json(['package' => $package->load('location')], 201);
    }

    public function pull(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'mobile', 'read');

        $data = $request->validate([
            'device_uuid' => ['nullable', 'string', 'max:160'],
            'module_key' => ['nullable', 'string', 'max:80', Rule::in($this->offlineModuleKeys())],
        ]);

        $device = ! blank($data['device_uuid'] ?? null)
            ? MobileDevice::query()
                ->visibleFor($request->user())
                ->where('user_id', $request->user()->id)
                ->where('device_uuid', $data['device_uuid'])
                ->first()
            : null;
        abort_if(! blank($data['device_uuid'] ?? null) && ! $device, 403, 'Appareil mobile non autorise.');

        $payload = $this->offlinePayload($request, $data['module_key'] ?? 'all');
        $log = SyncLog::query()->create([
            'mobile_device_id' => $device?->id,
            'user_id' => $request->user()->id,
            'location_id' => $request->user()->location_id,
            'sync_direction' => 'pull',
            'module_key' => $data['module_key'] ?? 'all',
            'records_pulled' => collect($payload)->flatten(1)->count(),
            'status' => 'success',
            'synced_at' => now(),
        ]);

        return response()->json(['payload' => $payload, 'sync_log' => $log]);
    }

    public function push(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'mobile', 'create');

        $data = $request->validate([
            'device_uuid' => ['nullable', 'string', 'max:160'],
            'module_key' => ['nullable', 'string', 'max:80', Rule::in($this->offlineModuleKeys())],
            'records' => ['required', 'array'],
            'records.*' => ['required', 'array'],
            'records.*.type' => ['required', 'string', 'max:80'],
            'records.*.client_uuid' => ['nullable', 'string', 'max:160'],
            'records.*.payload' => ['required', 'array'],
            'records.*.synced_at' => ['nullable', 'date'],
        ]);

        $device = ! blank($data['device_uuid'] ?? null)
            ? MobileDevice::query()
                ->visibleFor($request->user())
                ->where('user_id', $request->user()->id)
                ->where('device_uuid', $data['device_uuid'])
                ->first()
            : null;
        abort_if(! blank($data['device_uuid'] ?? null) && ! $device, 403, 'Appareil mobile non autorise.');

        $log = SyncLog::query()->create([
            'mobile_device_id' => $device?->id,
            'user_id' => $request->user()->id,
            'location_id' => $request->user()->location_id,
            'sync_direction' => 'push',
            'module_key' => $data['module_key'] ?? 'generic',
            'records_pushed' => count($data['records']),
            'conflicts_count' => 0,
            'status' => 'queued',
            'synced_at' => now(),
        ]);
        AuditLog::record($request, 'mobile_sync.push', $log, ['records' => count($data['records'])]);

        return response()->json(['message' => 'Donnees recues pour traitement.', 'sync_log' => $log], 202);
    }

    private function offlinePayload(Request $request, string $moduleKey): array
    {
        $user = $request->user();
        $payload = [];

        $include = function (string $key) use ($moduleKey, $user): bool {
            if ($moduleKey !== 'all' && $moduleKey !== $key) {
                return false;
            }

            return $user->canAccess($key, 'read');
        };

        if ($include('projects')) {
            $payload['projects'] = Project::query()->visibleFor($user)->select('id', 'code', 'title', 'status', 'progress', 'location_id')->get();
        }

        if ($include('beneficiaries')) {
            $payload['beneficiaries'] = Beneficiary::query()->visibleFor($user)->select('id', 'unique_code', 'first_name', 'last_name', 'category', 'location_id', 'project_id')->get();
        }

        if ($include('meal')) {
            $payload['indicators'] = Indicator::query()
                ->whereHas('project', fn ($query) => $query->visibleFor($user))
                ->select('id', 'project_id', 'code', 'name', 'unit', 'target_value')
                ->get();
        }

        if ($include('training')) {
            $payload['training_sessions'] = TrainingSession::query()->visibleFor($user)->select('id', 'code', 'title', 'topic', 'location_id', 'status')->get();
        }

        if ($include('gis')) {
            $payload['gis_features'] = GisFeature::query()->visibleFor($user)->select('id', 'gis_layer_id', 'location_id', 'name', 'feature_type', 'latitude', 'longitude', 'risk_level')->get();
        }

        return $payload;
    }

    private function offlineModuleKeys(): array
    {
        return ['all', 'projects', 'beneficiaries', 'meal', 'training', 'gis'];
    }
}
