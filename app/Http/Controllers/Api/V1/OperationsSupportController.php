<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\GisFeature;
use App\Models\GisLayer;
use App\Support\AuthorizesMenuAccess;
use App\Support\PaginatesLists;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class OperationsSupportController extends Controller
{
    use AuthorizesMenuAccess;
    use PaginatesLists;

    public function gisSummary(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'gis', 'read');

        $layers = GisLayer::query()->with('location', 'features')->visibleFor($request->user())->latest()->get();
        $features = GisFeature::query()->with('layer', 'location', 'project')->visibleFor($request->user())->latest()->get();

        return response()->json([
            'layers' => $layers,
            'features' => $features,
            'summary' => [
                'layers_total' => $layers->count(),
                'features_total' => $features->count(),
                'high_risk_features' => $features->where('risk_level', 'high')->count(),
                'public_layers' => $layers->where('is_public', true)->count(),
            ],
        ]);
    }

    public function storeGisLayer(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'gis', 'create');

        $data = $request->validate([
            'location_id' => ['nullable', 'exists:locations,id'],
            'code' => ['nullable', 'string', 'max:80', 'unique:gis_layers,code'],
            'name' => ['required', 'string', 'max:180'],
            'layer_type' => ['required', 'string', 'max:80'],
            'description' => ['nullable', 'string'],
            'is_public' => ['boolean'],
        ]);

        $data['code'] = blank($data['code'] ?? null) ? 'GIS-'.now()->format('Ymd').'-'.Str::upper(Str::random(4)) : $data['code'];
        $data['location_id'] = $request->user()->isGlobalAdmin() ? ($data['location_id'] ?? $request->user()->location_id) : $request->user()->location_id;
        $layer = GisLayer::query()->create($data);
        AuditLog::record($request, 'gis_layer.create', $layer);

        return response()->json(['layer' => $layer->load('location')], 201);
    }

    public function storeGisFeature(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'gis', 'create');

        $data = $request->validate([
            'gis_layer_id' => ['required', 'exists:gis_layers,id'],
            'location_id' => ['nullable', 'exists:locations,id'],
            'project_id' => ['nullable', 'exists:projects,id'],
            'name' => ['required', 'string', 'max:180'],
            'feature_type' => ['required', Rule::in(['point', 'zone', 'route', 'site'])],
            'latitude' => ['nullable', 'numeric', 'between:-90,90'],
            'longitude' => ['nullable', 'numeric', 'between:-180,180'],
            'risk_level' => ['required', Rule::in(['normal', 'medium', 'high'])],
            'properties' => ['nullable', 'array'],
            'status' => ['required', Rule::in(['active', 'inactive', 'archived'])],
        ]);

        $layer = GisLayer::query()->visibleFor($request->user())->findOrFail($data['gis_layer_id']);
        $data['location_id'] = $request->user()->isGlobalAdmin() ? ($data['location_id'] ?? $layer->location_id) : $request->user()->location_id;
        $feature = $layer->features()->create($data);
        AuditLog::record($request, 'gis_feature.create', $feature);

        return response()->json(['feature' => $feature->load('layer', 'location', 'project')], 201);
    }

}
