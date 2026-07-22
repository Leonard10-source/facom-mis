<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\ComplianceControl;
use App\Models\RiskMitigation;
use App\Models\RiskRegister;
use App\Support\AuthorizesMenuAccess;
use App\Support\AssertsVisibleRelations;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class RisksController extends Controller
{
    use AuthorizesMenuAccess;
    use AssertsVisibleRelations;

    public function summary(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'risks', 'read');

        $risks = RiskRegister::query()->with('project', 'location', 'mitigations', 'controls')->visibleFor($request->user())->latest()->get();
        $mitigations = RiskMitigation::query()->with('risk.location')->whereHas('risk', fn ($query) => $query->visibleFor($request->user()))->latest()->get();
        $controls = ComplianceControl::query()->with('risk', 'location')->visibleFor($request->user())->latest()->get();

        return response()->json([
            'risks' => $risks,
            'mitigations' => $mitigations,
            'controls' => $controls,
            'summary' => [
                'risks_total' => $risks->count(),
                'high_risks' => $risks->where('risk_score', '>=', 12)->count(),
                'open_risks' => $risks->where('status', 'open')->count(),
                'overdue_mitigations' => $mitigations->filter(fn (RiskMitigation $mitigation) => $mitigation->due_date?->isPast() && $mitigation->status !== 'completed')->count(),
                'failed_controls' => $controls->where('result', 'failed')->count(),
            ],
        ]);
    }

    public function storeRisk(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'risks', 'create');

        $data = $request->validate([
            'project_id' => ['nullable', 'exists:projects,id'],
            'location_id' => ['nullable', 'exists:locations,id'],
            'title' => ['required', 'string', 'max:220'],
            'category' => ['nullable', 'string', 'max:120'],
            'description' => ['nullable', 'string'],
            'likelihood' => ['required', 'integer', 'between:1,5'],
            'impact' => ['required', 'integer', 'between:1,5'],
            'owner_name' => ['nullable', 'string', 'max:180'],
            'status' => ['required', Rule::in(['open', 'monitoring', 'mitigated', 'closed'])],
            'workflow_status' => ['nullable', Rule::in(['draft', 'submitted'])],
        ]);

        $this->assertVisibleProject($request->user(), isset($data['project_id']) ? (int) $data['project_id'] : null);
        $data = $this->constrainWorkflowStatus($data);
        $data['risk_code'] = 'RSK-'.now()->format('Ymd').'-'.Str::upper(Str::random(5));
        $data['risk_score'] = (int) $data['likelihood'] * (int) $data['impact'];
        $data['location_id'] = $request->user()->isGlobalAdmin() ? ($data['location_id'] ?? $request->user()->location_id) : $request->user()->location_id;
        $risk = RiskRegister::query()->create($data);
        AuditLog::record($request, 'risk.create', $risk);

        return response()->json(['risk' => $risk->load('project', 'location')], 201);
    }

    public function storeMitigation(Request $request, RiskRegister $risk): JsonResponse
    {
        $this->authorizeMenu($request, 'risks', 'create');
        abort_unless(RiskRegister::query()->visibleFor($request->user())->whereKey($risk->id)->exists(), 403, 'Risque non autorise.');

        $data = $request->validate([
            'action' => ['required', 'string', 'max:220'],
            'description' => ['nullable', 'string'],
            'responsible_name' => ['nullable', 'string', 'max:180'],
            'due_date' => ['nullable', 'date'],
            'completed_at' => ['nullable', 'date'],
            'status' => ['required', Rule::in(['planned', 'ongoing', 'completed', 'cancelled'])],
        ]);

        $mitigation = $risk->mitigations()->create($data);
        AuditLog::record($request, 'risk_mitigation.create', $mitigation);

        return response()->json(['mitigation' => $mitigation->load('risk')], 201);
    }

    public function storeControl(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'risks', 'create');

        $data = $request->validate([
            'risk_register_id' => ['nullable', 'exists:risk_registers,id'],
            'location_id' => ['nullable', 'exists:locations,id'],
            'title' => ['required', 'string', 'max:220'],
            'standard' => ['nullable', 'string', 'max:160'],
            'frequency' => ['nullable', 'string', 'max:80'],
            'last_checked_at' => ['nullable', 'date'],
            'next_due_at' => ['nullable', 'date'],
            'result' => ['required', Rule::in(['pending', 'passed', 'failed', 'partial'])],
            'findings' => ['nullable', 'string'],
        ]);

        if (! blank($data['risk_register_id'] ?? null)) {
            RiskRegister::query()->visibleFor($request->user())->findOrFail($data['risk_register_id']);
        }

        $data['control_code'] = 'CTL-'.now()->format('Ymd').'-'.Str::upper(Str::random(5));
        $data['location_id'] = $request->user()->isGlobalAdmin() ? ($data['location_id'] ?? $request->user()->location_id) : $request->user()->location_id;
        $control = ComplianceControl::query()->create($data);
        AuditLog::record($request, 'compliance_control.create', $control);

        return response()->json(['control' => $control->load('risk', 'location')], 201);
    }
}
