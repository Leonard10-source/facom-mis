<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Jobs\GenerateExecutiveExport;
use App\Models\Asset;
use App\Models\AuditLog;
use App\Models\Beneficiary;
use App\Models\BiExport;
use App\Models\BiSnapshot;
use App\Models\Budget;
use App\Models\ComplianceControl;
use App\Models\Expense;
use App\Models\ManagedDocument;
use App\Models\Project;
use App\Models\PurchaseOrder;
use App\Models\PurchaseRequest;
use App\Models\RiskRegister;
use App\Models\StockItem;
use App\Models\TrainingParticipant;
use App\Support\AuthorizesMenuAccess;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ExecutiveController extends Controller
{
    use AuthorizesMenuAccess;

    public function summary(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'executive', 'read');

        $metrics = $this->executiveMetrics($request);
        $healthScore = max(0, min(100,
            100
            - ((int) $metrics['risks']['high_risks'] * 8)
            - ((int) $metrics['procurement']['pending_requests'] * 3)
            - ((int) $metrics['logistics']['stock_alerts'] * 3)
            - ((int) $metrics['operations']['documents_pending'] * 2)
        ));
        $priorityAlerts = collect([
            $metrics['risks']['high_risks'] > 0 ? $metrics['risks']['high_risks'].' risque(s) eleve(s)' : null,
            $metrics['procurement']['pending_requests'] > 0 ? $metrics['procurement']['pending_requests'].' demande(s) achat a traiter' : null,
            $metrics['logistics']['stock_alerts'] > 0 ? $metrics['logistics']['stock_alerts'].' alerte(s) stock' : null,
            $metrics['operations']['documents_pending'] > 0 ? $metrics['operations']['documents_pending'].' document(s) a valider' : null,
        ])->filter()->values();

        return response()->json([
            'metrics' => $metrics,
            'snapshots' => BiSnapshot::query()->with('location')->visibleFor($request->user())->latest()->limit(12)->get(),
            'exports' => BiExport::query()->with('location')->visibleFor($request->user())->latest()->limit(12)->get(),
            'health' => [
                'execution_rate' => $metrics['finance']['execution_rate'],
                'risk_pressure' => $metrics['risks']['high_risks'],
                'procurement_pipeline' => $metrics['procurement']['pending_requests'],
                'stock_alerts' => $metrics['logistics']['stock_alerts'],
            ],
            'statistics' => [
                'health_score' => $healthScore,
                'priority_alerts' => $priorityAlerts,
                'reporting_coverage' => [
                    'snapshots_total' => BiSnapshot::query()->visibleFor($request->user())->count(),
                    'exports_total' => BiExport::query()->visibleFor($request->user())->count(),
                    'last_snapshot_at' => optional(BiSnapshot::query()->visibleFor($request->user())->latest('generated_at')->first())->generated_at,
                ],
            ],
        ]);
    }

    public function storeSnapshot(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'executive', 'create');

        $data = $request->validate([
            'period' => ['nullable', 'string', 'max:80'],
            'scope' => ['nullable', 'string', 'max:80'],
            'location_id' => ['nullable', 'exists:locations,id'],
        ]);

        $snapshot = BiSnapshot::query()->create([
            'period' => $data['period'] ?? now()->format('Y-m'),
            'scope' => $data['scope'] ?? 'global',
            'location_id' => $request->user()->isGlobalAdmin() ? ($data['location_id'] ?? $request->user()->location_id) : $request->user()->location_id,
            'metrics' => $this->executiveMetrics($request),
            'generated_at' => now(),
        ]);
        AuditLog::record($request, 'bi_snapshot.create', $snapshot);

        return response()->json(['snapshot' => $snapshot->load('location')], 201);
    }

    public function exportCsv(Request $request)
    {
        $this->authorizeMenu($request, 'executive', 'export');

        $metrics = $this->executiveMetrics($request);
        $rows = [['Section', 'Indicateur', 'Valeur']];

        foreach ($metrics as $section => $values) {
            foreach ($values as $key => $value) {
                $rows[] = [$section, $key, $value];
            }
        }

        $export = BiExport::query()->create([
            'location_id' => $request->user()->isGlobalAdmin() ? $request->user()->location_id : $request->user()->location_id,
            'report_type' => 'executive-summary',
            'format' => 'csv',
            'status' => 'queued',
            'generated_at' => now(),
        ]);
        GenerateExecutiveExport::dispatch($export->id, $metrics);

        $csv = collect($rows)
            ->map(fn ($row) => collect($row)->map(fn ($value) => '"'.str_replace('"', '""', (string) $value).'"')->implode(','))
            ->implode("\n");

        return response($csv, 200, [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'Content-Disposition' => 'attachment; filename="executive-bi-facom.csv"',
        ]);
    }

    private function executiveMetrics(Request $request): array
    {
        $user = $request->user();
        $projects = Project::query()->visibleFor($user);
        $beneficiaries = Beneficiary::query()->visibleFor($user);
        $budgets = Budget::query()->visibleFor($user);
        $expenses = Expense::query()->visibleFor($user);
        $stockItems = StockItem::query()->visibleFor($user);
        $risks = RiskRegister::query()->visibleFor($user);
        $purchaseRequests = PurchaseRequest::query()->visibleFor($user);

        $budgetTotal = (float) (clone $budgets)->sum('revised_amount');
        $expenseTotal = (float) (clone $expenses)->sum('amount_usd');

        return [
            'programs' => [
                'projects_total' => (clone $projects)->count(),
                'projects_active' => (clone $projects)->where('status', 'active')->count(),
                'average_progress' => round((float) (clone $projects)->avg('progress'), 1),
                'beneficiaries_total' => (clone $beneficiaries)->count(),
                'beneficiaries_approved' => (clone $beneficiaries)->where('workflow_status', 'approved')->count(),
            ],
            'finance' => [
                'budget_revised' => round($budgetTotal, 2),
                'expenses_usd' => round($expenseTotal, 2),
                'execution_rate' => $budgetTotal > 0 ? round(($expenseTotal / $budgetTotal) * 100, 1) : 0,
            ],
            'operations' => [
                'assets_total' => Asset::query()->visibleFor($user)->count(),
                'training_participants' => TrainingParticipant::query()->whereHas('session', fn ($query) => $query->visibleFor($user))->count(),
                'documents_pending' => ManagedDocument::query()->visibleFor($user)->where('validation_status', 'pending')->count(),
            ],
            'risks' => [
                'open_risks' => (clone $risks)->where('status', 'open')->count(),
                'high_risks' => (clone $risks)->where('risk_score', '>=', 12)->count(),
                'failed_controls' => ComplianceControl::query()->visibleFor($user)->where('result', 'failed')->count(),
            ],
            'procurement' => [
                'requests_total' => (clone $purchaseRequests)->count(),
                'pending_requests' => (clone $purchaseRequests)->where('workflow_status', 'submitted')->count(),
                'orders_amount' => round((float) PurchaseOrder::query()->whereHas('request', fn ($query) => $query->visibleFor($user))->sum('total_amount'), 2),
            ],
            'logistics' => [
                'stock_items' => (clone $stockItems)->count(),
                'stock_alerts' => $stockItems->get()->filter(fn (StockItem $item) => (float) $item->quantity_on_hand <= (float) $item->minimum_quantity)->count(),
            ],
        ];
    }
}
