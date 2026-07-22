<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Services\DashboardService;
use App\Support\AuthorizesMenuAccess;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class DashboardController extends Controller
{
    use AuthorizesMenuAccess;

    public function __construct(private readonly DashboardService $dashboard)
    {
    }

    public function index(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'dashboard', 'read');

        return response()->json($this->dashboard->dashboard($request->user()));
    }

    public function programSummary(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'projects', 'read');

        return response()->json($this->dashboard->programSummary($request->user()));
    }

    public function exportProgramSummaryCsv(Request $request)
    {
        $this->authorizeMenu($request, 'projects', 'export');

        $report = $this->dashboard->programSummary($request->user());
        $rows = [
            ['Type', 'Libelle', 'Valeur'],
            ['Synthese', 'Projets total', $report['summary']['projects_total']],
            ['Synthese', 'Projets actifs', $report['summary']['projects_active']],
            ['Synthese', 'Beneficiaires total', $report['summary']['beneficiaries_total']],
            ['Synthese', 'Beneficiaires approuves', $report['summary']['beneficiaries_approved']],
            ['Synthese', 'Indicateurs total', $report['summary']['indicators_total']],
            ['Synthese', 'Taux atteinte indicateurs', $report['summary']['indicator_achievement_rate'].'%'],
        ];

        foreach ($report['by_location'] as $location) {
            $rows[] = ['Localisation', $location->location, $location->beneficiaries];
        }

        foreach ($report['projects'] as $project) {
            $rows[] = ['Projet', $project->title, $project->progress.'%'];
        }

        $csv = collect($rows)
            ->map(fn ($row) => collect($row)->map(fn ($value) => '"'.str_replace('"', '""', (string) $value).'"')->implode(','))
            ->implode("\n");

        return response($csv, 200, [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'Content-Disposition' => 'attachment; filename="rapport-programmes-facom.csv"',
        ]);
    }
}
