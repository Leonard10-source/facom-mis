<?php

namespace App\Http\Controllers;

use App\Models\ApprovalRequest;
use App\Models\Asset;
use App\Models\Beneficiary;
use App\Models\BiSnapshot;
use App\Models\Budget;
use App\Models\CommunicationMessage;
use App\Models\Expense;
use App\Models\CriticalAlert;
use App\Models\CommunityFeedback;
use App\Models\Employee;
use App\Models\ManagedDocument;
use App\Models\GisLayer;
use App\Models\Indicator;
use App\Models\Location;
use App\Models\MobileDevice;
use App\Models\Partner;
use App\Models\Project;
use App\Models\PurchaseRequest;
use App\Models\PublicPost;
use App\Models\RiskRegister;
use App\Models\SecurityIncident;
use App\Models\TrainingSession;
use App\Models\Warehouse;
use App\Support\ExportBranding;
use App\Support\ExportCellSanitizer;
use App\Support\PaginatesLists;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

class MvpApiController extends Controller
{
    use PaginatesLists;
    public function exportModule(Request $request, string $moduleKey, string $format)
    {
        abort_unless(in_array($format, ['pdf', 'excel'], true), 404, 'Format export non supporte.');
        $config = $this->moduleExportConfig($moduleKey);
        abort_if(empty($config), 404, 'Module export non supporte.');

        $authMenu = match (true) {
            str_starts_with($moduleKey, 'finance') => 'finance',
            default => $moduleKey,
        };
        $this->authorizeMenu($request, $authMenu, 'export');

        $model = $config['model'];
        $query = $model::query();

        if (! empty($config['with'])) {
            $query->with($config['with']);
        }

        if (method_exists($model, 'scopeVisibleFor')) {
            $query->visibleFor($request->user());
        }

        if (! empty($config['whereHas'])) {
            foreach ($config['whereHas'] as $relation => $callback) {
                $query->whereHas($relation, fn ($relationQuery) => $callback($relationQuery, $request));
            }
        }

        $this->applyExportFilters($query, $request, $model, $config);
        if (! $this->applyExportSorting($query, $request, $model, $config)) {
            $query->latest();
        }

        $records = $query->limit(1000)->get();
        $rows = $records->map(function ($record) use ($config) {
            return collect($config['columns'])->map(fn ($resolver) => $resolver($record))->values()->all();
        })->all();
        $headers = array_keys($config['columns']);
        $title = $config['title'];
        $filename = Str::slug($config['title'].'-'.now()->format('Ymd-His'));
        $user = $request->user();
        if ($user && ! $user->relationLoaded('location')) {
            $user->load('location');
        }
        $generationLocation = ExportBranding::generationLocation($user);
        $metadata = $this->exportMetadata($request, $config['title'], count($rows));

        if ($format === 'excel') {
            return response($this->excelTable($title, $headers, $rows, $metadata, $generationLocation), 200, [
                'Content-Type' => 'application/vnd.ms-excel; charset=UTF-8',
                'Content-Disposition' => 'attachment; filename="'.$filename.'.xls"',
            ]);
        }

        [$pdfHeaders, $pdfRows] = $this->pdfExportDataset($headers, $rows, $config);

        return response($this->simplePdf($title, $pdfHeaders, $pdfRows, $metadata, $generationLocation), 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => 'attachment; filename="'.$filename.'.pdf"',
        ]);
    }

    private function applyExportFilters($query, Request $request, string $model, array $config): void
    {
        $table = (new $model)->getTable();
        $search = trim((string) $request->query('search', ''));

        if ($search !== '') {
            $query->where(function ($searchQuery) use ($config, $search, $table) {
                foreach ($config['search'] ?? [] as $column) {
                    if (Schema::hasColumn($table, $column)) {
                        $searchQuery->orWhere($column, 'like', '%'.$search.'%');
                    }
                }
            });
        }

        if ($request->filled('status')) {
            $status = $request->query('status');
            $query->where(function ($statusQuery) use ($table, $status) {
                foreach (['status', 'consent_status', 'priority', 'severity'] as $column) {
                    if (Schema::hasColumn($table, $column)) {
                        $statusQuery->orWhere($column, $status);
                    }
                }
            });
        }

        foreach (['workflow_status', 'location_id', 'project_id'] as $field) {
            $value = $request->query($field);
            if (! blank($value) && Schema::hasColumn($table, $field)) {
                $query->where($field, $value);
            }
        }

        $dateColumn = $config['date_column'] ?? 'created_at';
        if (Schema::hasColumn($table, $dateColumn)) {
            if ($request->filled('date_from')) {
                $query->whereDate($dateColumn, '>=', $request->query('date_from'));
            }

            if ($request->filled('date_to')) {
                $query->whereDate($dateColumn, '<=', $request->query('date_to'));
            }
        }
    }

    private function applyExportSorting($query, Request $request, string $model, array $config): bool
    {
        $sortBy = (string) $request->query('sort_by', '');
        if ($sortBy === '') {
            return false;
        }

        $table = (new $model)->getTable();
        $direction = $request->query('sort_order') === 'asc' ? 'asc' : 'desc';
        $sortMap = $config['sort_map'] ?? [];

        if (isset($sortMap[$sortBy])) {
            foreach ((array) $sortMap[$sortBy] as $column) {
                if (Schema::hasColumn($table, $column)) {
                    $query->orderBy($column, $direction);
                }
            }

            return true;
        }

        if (Schema::hasColumn($table, $sortBy)) {
            $query->orderBy($sortBy, $direction);

            return true;
        }

        return false;
    }

    private function moduleExportConfig(string $moduleKey): array
    {
        return [
            'beneficiaries' => [
                'title' => 'Beneficiaires',
                'model' => Beneficiary::class,
                'with' => ['location', 'project', 'vulnerabilities'],
                'search' => ['unique_code', 'first_name', 'last_name', 'phone', 'id_document_number'],
                'columns' => [
                    'Code' => fn ($item) => $item->unique_code,
                    'Nom' => fn ($item) => trim($item->first_name.' '.$item->last_name),
                    'Genre' => fn ($item) => $item->gender,
                    'Projet' => fn ($item) => $item->project?->title,
                    'Localisation' => fn ($item) => $item->location?->name,
                    'Consentement' => fn ($item) => $item->consent_status,
                    'Workflow' => fn ($item) => $item->workflow_status,
                    'Vulnerabilites' => fn ($item) => $item->vulnerabilities->pluck('name')->implode(', '),
                ],
            ],
            'projects' => [
                'title' => 'Portefeuille projets',
                'model' => Project::class,
                'with' => ['location'],
                'search' => ['code', 'title', 'objective'],
                'columns' => [
                    'Code' => fn ($item) => $item->code,
                    'Projet' => fn ($item) => $item->title,
                    'Localisation' => fn ($item) => $item->location?->name ?: 'Global',
                    'Statut' => fn ($item) => $item->status,
                    'Workflow' => fn ($item) => $item->workflow_status,
                    'Progression' => fn ($item) => $item->progress.'%',
                    'Budget' => fn ($item) => $item->planned_budget.' '.$item->currency,
                ],
            ],
            'meal' => [
                'title' => 'Indicateurs MEAL',
                'model' => Indicator::class,
                'with' => ['project.location'],
                'whereHas' => ['project' => fn ($query, Request $request) => $query->visibleFor($request->user())],
                'search' => ['code', 'name', 'definition', 'frequency'],
                'columns' => [
                    'Code' => fn ($item) => $item->code,
                    'Indicateur' => fn ($item) => $item->name,
                    'Projet' => fn ($item) => $item->project?->title,
                    'Type' => fn ($item) => $item->type,
                    'Frequence' => fn ($item) => $item->frequency,
                    'Baseline' => fn ($item) => $item->baseline_value,
                    'Cible' => fn ($item) => $item->target_value.' '.$item->unit,
                ],
            ],
            'finance' => [
                'title' => 'Budgets',
                'model' => Budget::class,
                'with' => ['project', 'location'],
                'search' => ['code', 'title', 'currency'],
                'columns' => [
                    'Code' => fn ($item) => $item->code,
                    'Budget' => fn ($item) => $item->title,
                    'Projet' => fn ($item) => $item->project?->title,
                    'Localisation' => fn ($item) => $item->location?->name,
                    'Montant planifie' => fn ($item) => $item->planned_amount.' '.$item->currency,
                    'Montant revise' => fn ($item) => $item->revised_amount.' '.$item->currency,
                    'Statut' => fn ($item) => $item->status,
                    'Workflow' => fn ($item) => $item->workflow_status,
                ],
            ],
            'finance-expenses' => [
                'title' => 'Depenses',
                'model' => Expense::class,
                'with' => ['project', 'budget'],
                'search' => ['reference', 'description', 'vendor', 'currency', 'workflow_status'],
                'date_column' => 'expense_date',
                'columns' => [
                    'Reference' => fn ($item) => $item->reference,
                    'Date' => fn ($item) => optional($item->expense_date)->format('Y-m-d'),
                    'Description' => fn ($item) => $item->description,
                    'Projet' => fn ($item) => $item->project?->title,
                    'Budget' => fn ($item) => $item->budget?->title,
                    'Montant' => fn ($item) => $item->amount.' '.$item->currency,
                    'USD' => fn ($item) => $item->amount_usd,
                    'Fournisseur' => fn ($item) => $item->vendor,
                    'Workflow' => fn ($item) => $item->workflow_status,
                ],
            ],
            'documents' => [
                'title' => 'Registre documents GED',
                'model' => ManagedDocument::class,
                'with' => ['folder', 'location'],
                'search' => ['title', 'reference', 'document_type', 'module_key', 'original_name', 'validation_status', 'confidentiality'],
                'date_column' => 'created_at',
                'columns' => [
                    'Reference' => fn ($item) => $item->reference,
                    'Titre' => fn ($item) => $item->title,
                    'Type' => fn ($item) => $item->document_type,
                    'Dossier' => fn ($item) => $item->folder?->name ?: '—',
                    'Localisation' => fn ($item) => $item->location?->name ?: 'Global',
                    'Confidentialite' => fn ($item) => $item->confidentiality,
                    'Validation' => fn ($item) => $item->validation_status,
                    'Expiration' => fn ($item) => optional($item->expires_at)->format('Y-m-d'),
                    'Fichier' => fn ($item) => $item->original_name,
                ],
            ],
            'training' => [
                'title' => 'Sessions de formation',
                'model' => TrainingSession::class,
                'with' => ['project', 'location'],
                'search' => ['code', 'title', 'topic', 'facilitator'],
                'date_column' => 'starts_at',
                'columns' => [
                    'Code' => fn ($item) => $item->code,
                    'Session' => fn ($item) => $item->title,
                    'Theme' => fn ($item) => $item->topic,
                    'Projet' => fn ($item) => $item->project?->title,
                    'Localisation' => fn ($item) => $item->location?->name,
                    'Debut' => fn ($item) => optional($item->starts_at)->format('Y-m-d'),
                    'Statut' => fn ($item) => $item->status,
                ],
            ],
            'assets' => [
                'title' => 'Inventaire actifs',
                'model' => Asset::class,
                'with' => ['project', 'location'],
                'search' => ['asset_code', 'name', 'category', 'serial_number'],
                'columns' => [
                    'Code' => fn ($item) => $item->asset_code,
                    'Actif' => fn ($item) => $item->name,
                    'Categorie' => fn ($item) => $item->category,
                    'Projet' => fn ($item) => $item->project?->title,
                    'Localisation' => fn ($item) => $item->location?->name,
                    'Etat' => fn ($item) => $item->condition,
                    'Statut' => fn ($item) => $item->status,
                ],
            ],
            'risks' => [
                'title' => 'Registre des risques',
                'model' => RiskRegister::class,
                'with' => ['project', 'location'],
                'search' => ['risk_code', 'title', 'category', 'owner_name'],
                'columns' => [
                    'Code' => fn ($item) => $item->risk_code,
                    'Risque' => fn ($item) => $item->title,
                    'Categorie' => fn ($item) => $item->category,
                    'Projet' => fn ($item) => $item->project?->title,
                    'Score' => fn ($item) => $item->risk_score,
                    'Responsable' => fn ($item) => $item->owner_name,
                    'Statut' => fn ($item) => $item->status,
                ],
            ],
            'procurement' => [
                'title' => 'Demandes achat',
                'model' => PurchaseRequest::class,
                'with' => ['project', 'location'],
                'search' => ['request_number', 'title', 'justification'],
                'date_column' => 'needed_by',
                'columns' => [
                    'Numero' => fn ($item) => $item->request_number,
                    'Demande' => fn ($item) => $item->title,
                    'Projet' => fn ($item) => $item->project?->title,
                    'Localisation' => fn ($item) => $item->location?->name,
                    'Montant' => fn ($item) => $item->estimated_amount.' '.$item->currency,
                    'Statut' => fn ($item) => $item->status,
                    'Workflow' => fn ($item) => $item->workflow_status,
                ],
            ],
            'executive' => [
                'title' => 'Snapshots BI',
                'model' => BiSnapshot::class,
                'with' => ['location'],
                'search' => ['period', 'scope'],
                'date_column' => 'generated_at',
                'columns' => [
                    'Periode' => fn ($item) => $item->period,
                    'Portee' => fn ($item) => $item->scope,
                    'Localisation' => fn ($item) => $item->location?->name ?: 'Global',
                    'Genere le' => fn ($item) => optional($item->generated_at)->format('Y-m-d H:i'),
                ],
            ],
            'portal' => [
                'title' => 'Publications portail',
                'model' => PublicPost::class,
                'search' => ['slug', 'title', 'post_type', 'language'],
                'date_column' => 'published_at',
                'columns' => [
                    'Titre' => fn ($item) => $item->title,
                    'Slug' => fn ($item) => $item->slug,
                    'Type' => fn ($item) => $item->post_type,
                    'Langue' => fn ($item) => $item->language,
                    'Statut' => fn ($item) => $item->status,
                    'Publication' => fn ($item) => optional($item->published_at)->format('Y-m-d'),
                ],
            ],
            'mobile' => [
                'title' => 'Appareils mobiles',
                'model' => MobileDevice::class,
                'with' => ['user', 'location'],
                'search' => ['device_uuid', 'device_name', 'platform', 'app_version'],
                'columns' => [
                    'UUID' => fn ($item) => $item->device_uuid,
                    'Appareil' => fn ($item) => $item->device_name,
                    'Plateforme' => fn ($item) => $item->platform,
                    'Version' => fn ($item) => $item->app_version,
                    'Utilisateur' => fn ($item) => $item->user?->name,
                    'Localisation' => fn ($item) => $item->location?->name,
                    'Statut' => fn ($item) => $item->status,
                ],
            ],
            'notifications' => [
                'title' => 'Alertes critiques',
                'model' => CriticalAlert::class,
                'with' => ['rule', 'location'],
                'search' => ['alert_code', 'title', 'message', 'severity'],
                'columns' => [
                    'Code' => fn ($item) => $item->alert_code,
                    'Alerte' => fn ($item) => $item->title,
                    'Severite' => fn ($item) => $item->severity,
                    'Regle' => fn ($item) => $item->rule?->rule_name,
                    'Localisation' => fn ($item) => $item->location?->name ?: 'Global',
                    'Statut' => fn ($item) => $item->status,
                ],
            ],
            'workflow' => [
                'title' => 'Demandes de validation',
                'model' => ApprovalRequest::class,
                'with' => ['workflow', 'location', 'requester'],
                'search' => ['request_code', 'title', 'record_type', 'justification'],
                'columns' => [
                    'Code' => fn ($item) => $item->request_code,
                    'Demande' => fn ($item) => $item->title,
                    'Circuit' => fn ($item) => $item->workflow?->name,
                    'Type' => fn ($item) => $item->record_type,
                    'Demandeur' => fn ($item) => $item->requester?->name,
                    'Localisation' => fn ($item) => $item->location?->name ?: 'Global',
                    'Statut' => fn ($item) => $item->status,
                ],
            ],
            'communication' => [
                'title' => 'Messages internes',
                'model' => CommunicationMessage::class,
                'with' => ['sender', 'location', 'group'],
                'search' => ['subject', 'body', 'priority'],
                'date_column' => 'sent_at',
                'columns' => [
                    'Objet' => fn ($item) => $item->subject,
                    'Groupe' => fn ($item) => $item->group?->name,
                    'Priorite' => fn ($item) => $item->priority,
                    'Expediteur' => fn ($item) => $item->sender?->name,
                    'Localisation' => fn ($item) => $item->location?->name ?: 'Global',
                    'Envoi' => fn ($item) => optional($item->sent_at)->format('Y-m-d H:i'),
                ],
            ],
            'feedback' => [
                'title' => 'Plaintes et feedback',
                'model' => CommunityFeedback::class,
                'with' => ['channel', 'location'],
                'search' => ['case_number', 'summary', 'category', 'complainant_name'],
                'columns' => [
                    'Numero' => fn ($item) => $item->case_number,
                    'Type' => fn ($item) => $item->feedback_type,
                    'Categorie' => fn ($item) => $item->category,
                    'Priorite' => fn ($item) => $item->priority,
                    'Resume' => fn ($item) => $item->summary,
                    'Statut' => fn ($item) => $item->status,
                ],
            ],
            'hr' => [
                'title' => 'Employes',
                'model' => Employee::class,
                'with' => ['location', 'project', 'contracts'],
                'search' => ['employee_code', 'first_name', 'last_name', 'job_title', 'department', 'email', 'phone', 'supervisor_name'],
                'date_column' => 'hire_date',
                'sort_map' => [
                    'name' => ['last_name', 'first_name'],
                    'title' => ['last_name', 'first_name'],
                ],
                'pdf_columns' => ['Matricule', 'Nom', 'Fonction', 'Departement', 'Localisation', 'Projet', 'Statut', 'Contrat', 'Telephone', 'Superviseur'],
                'columns' => [
                    'Matricule' => fn ($item) => $item->employee_code,
                    'Nom' => fn ($item) => trim($item->first_name.' '.$item->last_name),
                    'Fonction' => fn ($item) => $item->job_title,
                    'Departement' => fn ($item) => $item->department,
                    'Localisation' => fn ($item) => $item->location?->name ?: 'Global',
                    'Projet' => fn ($item) => $item->project?->title ?: 'Non affecte',
                    'Statut' => fn ($item) => ['active' => 'Actif', 'inactive' => 'Inactif', 'terminated' => 'Termine'][$item->status] ?? $item->status,
                    'Contrat' => fn ($item) => $item->contracts->contains('status', 'active') ? 'Contrat actif' : 'Sans contrat actif',
                    'Email' => fn ($item) => $item->email,
                    'Telephone' => fn ($item) => $item->phone,
                    'Superviseur' => fn ($item) => $item->supervisor_name ?: 'N/A',
                    'Contact urgence' => fn ($item) => trim(($item->emergency_contact_name ?: 'N/A').' / '.($item->emergency_contact_phone ?: 'N/A')),
                    'Embauche' => fn ($item) => optional($item->hire_date)->format('Y-m-d'),
                ],
            ],
            'logistics' => [
                'title' => 'Entrepots',
                'model' => Warehouse::class,
                'with' => ['location'],
                'search' => ['code', 'name', 'manager_name'],
                'columns' => [
                    'Code' => fn ($item) => $item->code,
                    'Entrepot' => fn ($item) => $item->name,
                    'Responsable' => fn ($item) => $item->manager_name,
                    'Localisation' => fn ($item) => $item->location?->name,
                    'Statut' => fn ($item) => $item->status,
                ],
            ],
            'partnerships' => [
                'title' => 'Partenaires',
                'model' => Partner::class,
                'with' => ['location'],
                'search' => ['name', 'type', 'contact_name', 'email', 'phone'],
                'columns' => [
                    'Partenaire' => fn ($item) => $item->name,
                    'Type' => fn ($item) => $item->type,
                    'Contact' => fn ($item) => $item->contact_name,
                    'Email' => fn ($item) => $item->email,
                    'Telephone' => fn ($item) => $item->phone,
                    'Localisation' => fn ($item) => $item->location?->name ?: 'Global',
                ],
            ],
            'gis' => [
                'title' => 'Couches SIG',
                'model' => GisLayer::class,
                'with' => ['location'],
                'search' => ['name', 'layer_type', 'description'],
                'columns' => [
                    'Couche' => fn ($item) => $item->name,
                    'Type' => fn ($item) => $item->layer_type,
                    'Localisation' => fn ($item) => $item->location?->name ?: 'Global',
                    'Visible portail' => fn ($item) => $item->is_public ? 'Oui' : 'Non',
                    'Description' => fn ($item) => $item->description,
                ],
            ],
            'audit' => [
                'title' => 'Incidents de securite',
                'model' => SecurityIncident::class,
                'with' => ['location'],
                'search' => ['incident_code', 'title', 'category', 'severity'],
                'columns' => [
                    'Code' => fn ($item) => $item->incident_code,
                    'Incident' => fn ($item) => $item->title,
                    'Severite' => fn ($item) => $item->severity,
                    'Categorie' => fn ($item) => $item->category,
                    'Localisation' => fn ($item) => $item->location?->name ?: 'Global',
                    'Statut' => fn ($item) => $item->status,
                ],
            ],
        ][$moduleKey] ?? [];
    }

    private function exportMetadata(Request $request, string $documentTitle, int $rowCount): array
    {
        $user = $request->user();
        if ($user && ! $user->relationLoaded('location')) {
            $user->load('location');
        }

        $locationLabel = $request->filled('location_id')
            ? (Location::query()->whereKey($request->query('location_id'))->value('name') ?: $request->query('location_id'))
            : null;
        $projectLabel = $request->filled('project_id')
            ? (Project::query()->whereKey($request->query('project_id'))->value('title') ?: $request->query('project_id'))
            : null;
        $filters = collect([
            'Recherche' => $request->query('search'),
            'Statut' => $request->query('status'),
            'Workflow' => $request->query('workflow_status'),
            'Localisation' => $locationLabel,
            'Projet' => $projectLabel,
            'Du' => $request->query('date_from'),
            'Au' => $request->query('date_to'),
        ])->filter(fn ($value) => ! blank($value));

        $metadata = [
            'Document' => $documentTitle,
            'Genere le' => now()->format('d/m/Y H:i'),
            'Genere par' => $user?->name ?: 'Utilisateur FACOM',
            'Perimetre' => $user?->isGlobalAdmin() ? 'Global' : ($user?->location?->name ?: 'Local'),
            'Nombre de lignes' => $rowCount,
        ];

        if ($filters->isNotEmpty()) {
            $metadata['Filtres'] = $filters->map(fn ($value, $label) => $label.': '.$value)->implode(' | ');
        }

        if ($request->filled('sort_by')) {
            $metadata['Tri'] = $request->query('sort_by').' / '.($request->query('sort_order') === 'asc' ? 'croissant' : 'decroissant');
        }

        return ExportBranding::enrichMetadata($metadata, $user);
    }

    private function pdfExportDataset(array $headers, array $rows, array $config): array
    {
        $preferredColumns = $config['pdf_columns'] ?? [];
        if (empty($preferredColumns)) {
            return [$headers, $rows];
        }

        $indexes = collect($preferredColumns)
            ->map(fn ($column) => array_search($column, $headers, true))
            ->filter(fn ($index) => $index !== false)
            ->values()
            ->all();

        if (empty($indexes)) {
            return [$headers, $rows];
        }

        $pdfHeaders = collect($indexes)->map(fn ($index) => $headers[$index])->all();
        $pdfRows = collect($rows)->map(fn ($row) => collect($indexes)->map(fn ($index) => $row[$index] ?? '')->all())->all();

        return [$pdfHeaders, $pdfRows];
    }

    private function excelTable(string $title, array $headers, array $rows, array $metadata = [], string $generationLocation = 'Non precisee'): string
    {
        $contacts = ExportBranding::contactBlock();
        $logoUri = ExportBranding::logoDataUri();
        $generationLocation = $generationLocation !== '' ? $generationLocation : 'Non precisee';

        $html = '<!DOCTYPE html><html><head><meta charset="UTF-8"><title>'.e($title).'</title><style>
            body{font-family:Calibri,"Segoe UI",Arial,Helvetica,sans-serif;background:#e8eef4;color:#1f2937;margin:0;padding:22px;-webkit-font-smoothing:antialiased;}
            .sheet{max-width:1180px;margin:0 auto;background:#ffffff;border:1px solid #c9d6e5;border-radius:20px;overflow:hidden;box-shadow:0 18px 42px rgba(15,23,42,.08);}
            .letterhead{display:flex;gap:22px;align-items:center;padding:22px 28px;background:linear-gradient(135deg,#0b2748 0%,#163f6b 55%,#1f5f7a 100%);color:#fff;}
            .logo-wrap{width:88px;height:88px;border-radius:50%;background:#fff;display:flex;align-items:center;justify-content:center;overflow:hidden;flex:0 0 auto;box-shadow:0 10px 24px rgba(0,0,0,.22);}
            .logo-wrap img{width:100%;height:100%;object-fit:contain;display:block;}
            .logo-fallback{font-weight:900;color:#1d4e86;font-size:22px;}
            .brand-block{flex:1 1 auto;min-width:0;}
            .brand-block .org{margin:0 0 4px;font-size:12px;letter-spacing:.14em;text-transform:uppercase;opacity:.88;font-weight:700;}
            .brand-block h1{margin:0;font-size:30px;line-height:1.08;font-weight:800;letter-spacing:-.02em;}
            .brand-block .system{margin:6px 0 0;font-size:13px;opacity:.92;font-weight:600;}
            .contact-block{min-width:250px;padding:12px 14px;border:1px solid rgba(255,255,255,.22);border-radius:14px;background:rgba(255,255,255,.08);font-size:12.5px;line-height:1.55;font-weight:600;}
            .contact-block strong{display:block;margin-bottom:6px;font-size:11px;letter-spacing:.1em;text-transform:uppercase;opacity:.9;font-weight:800;}
            .contact-block span{display:block;}
            .accent{height:5px;background:linear-gradient(90deg,#2f7d5b,#2563a9);}
            .doc-title{padding:22px 28px 10px;border-bottom:1px solid #e8eef4;}
            .doc-title h2{margin:0;font-size:26px;line-height:1.2;color:#0b2748;font-weight:800;letter-spacing:-.02em;}
            .doc-title p{margin:8px 0 0;color:#5b6b7c;font-size:13px;font-weight:600;}
            .section{padding:16px 28px 18px;}
            .section h3{margin:0 0 14px;font-size:15px;line-height:1.3;color:#1d4e86;font-weight:800;border-left:4px solid #2f7d5b;padding-left:12px;letter-spacing:.02em;text-transform:uppercase;}
            .meta{width:100%;border-collapse:separate;border-spacing:0 7px;margin-bottom:4px;}
            .meta td{padding:12px 14px;border-top:1px solid #e2e8f0;border-bottom:1px solid #e2e8f0;font-size:13.5px;line-height:1.4;vertical-align:middle;}
            .meta td:first-child{width:220px;background:#f3f7fb;color:#163f6b;font-size:12px;font-weight:800;text-transform:uppercase;letter-spacing:.04em;border-left:1px solid #e2e8f0;border-radius:10px 0 0 10px;}
            .meta td:last-child{color:#10233d;font-size:14px;font-weight:700;border-right:1px solid #e2e8f0;border-radius:0 10px 10px 0;}
            .data{width:100%;border-collapse:collapse;margin-top:8px;border:1px solid #cfd9e7;}
            .data th{background:#1d4e86;color:#ffffff;text-align:left;padding:13px 14px;border:1px solid #163f6c;font-size:12.5px;font-weight:800;text-transform:uppercase;letter-spacing:.04em;line-height:1.25;}
            .data td{padding:12px 14px;border:1px solid #dce5ef;font-size:13.5px;line-height:1.4;vertical-align:top;color:#1f2937;font-weight:600;}
            .data tr:nth-child(even) td{background:#f8fbff;}
            .empty{padding:16px;border:1px dashed #9fb2c8;color:#64748b;background:#f8fafc;border-radius:12px;font-size:13px;font-weight:600;}
            .footer{padding:14px 28px 20px;color:#64748b;font-size:11.5px;border-top:1px solid #e2e8f0;background:#f8fafc;line-height:1.55;font-weight:600;}
        </style></head><body><div class="sheet">';

        $html .= '<div class="letterhead"><div class="logo-wrap">';
        $html .= $logoUri
            ? '<img src="'.e($logoUri).'" alt="Logo FACOM">'
            : '<span class="logo-fallback">F</span>';
        $html .= '</div><div class="brand-block"><p class="org">'.e($contacts['org']).'</p><h1>'.e($contacts['system']).'</h1><p class="system">Document officiel d\'export</p></div>';
        $html .= '<div class="contact-block"><strong>Contacts</strong>';
        foreach ($contacts['phones'] as $phone) {
            $html .= '<span>Tel. '.e($phone).'</span>';
        }
        foreach ($contacts['emails'] as $email) {
            $html .= '<span>Email '.e($email).'</span>';
        }
        $html .= '<span>Localisation : '.e($generationLocation).'</span></div></div><div class="accent"></div>';

        $html .= '<div class="doc-title"><h2>'.e($title).'</h2><p>Export genere le '.e((string) ($metadata['Genere le'] ?? now()->format('d/m/Y H:i'))).' · '.e($generationLocation).'</p></div>';
        $html .= '<div class="section"><h3>Informations du document</h3><table class="meta">';
        foreach ($metadata as $label => $value) {
            $html .= '<tr><td>'.e((string) $label).'</td><td>'.e(ExportCellSanitizer::sanitize($value)).'</td></tr>';
        }
        $html .= '</table></div><div class="section"><h3>Donnees exportees</h3>';

        if (empty($rows)) {
            $html .= '<div class="empty">Aucune donnee ne correspond aux criteres selectionnes.</div>';
        } else {
            $html .= '<table class="data"><thead><tr>';
            foreach ($headers as $header) {
                $html .= '<th>'.e($header).'</th>';
            }
            $html .= '</tr></thead><tbody>';
            foreach ($rows as $row) {
                $html .= '<tr>';
                foreach ($row as $value) {
                    $html .= '<td>'.e(ExportCellSanitizer::sanitize($value)).'</td>';
                }
                $html .= '</tr>';
            }
            $html .= '</tbody></table>';
        }

        return $html.'</div><div class="footer">'.e($this->exportFooterText()).'</div></div></body></html>';
    }

    private function simplePdf(string $title, array $headers, array $rows, array $metadata = [], string $generationLocation = 'Non precisee'): string
    {
        $logo = ExportBranding::logoJpeg();
        $contacts = ExportBranding::contactBlock();
        $generationLocation = $generationLocation !== '' ? $generationLocation : 'Non precisee';

        $introLines = [
            [Str::upper($title), 18, 'center', 'bold'],
            ['', 8],
            ['Informations du document', 11, 'left', 'bold'],
        ];

        foreach ($metadata as $label => $value) {
            $introLines[] = [$label.' : '.$value, 9.5, 'left', 'regular'];
        }

        $introLines[] = ['', 8];
        $introLines[] = ['Donnees exportees', 11, 'left', 'bold'];

        $pages = $this->pdfTablePages($title, $introLines, $headers, $rows, $logo !== null);

        $objects = [
            '<< /Type /Catalog /Pages 2 0 R >>',
            '',
            '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
            '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>',
        ];

        $imageObjectNumber = null;
        if ($logo) {
            $imageObjectNumber = 5;
            $objects[] = '<< /Type /XObject /Subtype /Image /Width '.$logo['width'].' /Height '.$logo['height']
                .' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '.strlen($logo['binary'])
                ." >>\nstream\n".$logo['binary']."\nendstream";
        }

        $kids = [];

        foreach ($pages as $pageIndex => $lines) {
            $pageObjectNumber = count($objects) + 1;
            $contentObjectNumber = $pageObjectNumber + 1;
            $kids[] = $pageObjectNumber.' 0 R';
            $content = $this->pdfPageContent(
                $lines['text'],
                $pageIndex + 1,
                count($pages),
                $lines['headers'],
                $lines['rows'],
                $contacts,
                $generationLocation,
                $imageObjectNumber !== null,
            );
            $resources = '/Font << /F1 3 0 R /F2 4 0 R >>';
            if ($imageObjectNumber !== null) {
                $resources .= ' /XObject << /Im1 '.$imageObjectNumber.' 0 R >>';
            }
            $objects[] = '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 842 595] /Resources << '.$resources.' >> /Contents '.$contentObjectNumber.' 0 R >>';
            $objects[] = '<< /Length '.strlen($content)." >>\nstream\n".$content."\nendstream";
        }

        $objects[1] = '<< /Type /Pages /Kids ['.implode(' ', $kids).'] /Count '.count($pages).' >>';

        $pdf = "%PDF-1.4\n";
        $offsets = [0];
        foreach ($objects as $index => $object) {
            $offsets[] = strlen($pdf);
            $pdf .= ($index + 1)." 0 obj\n".$object."\nendobj\n";
        }

        $xref = strlen($pdf);
        $pdf .= "xref\n0 ".(count($objects) + 1)."\n0000000000 65535 f \n";
        foreach (array_slice($offsets, 1) as $offset) {
            $pdf .= str_pad((string) $offset, 10, '0', STR_PAD_LEFT)." 00000 n \n";
        }

        return $pdf.'trailer << /Size '.(count($objects) + 1)." /Root 1 0 R >>\nstartxref\n".$xref."\n%%EOF";
    }

    private function pdfTablePages(string $title, array $introLines, array $headers, array $rows, bool $withLogo = false): array
    {
        if (empty($rows)) {
            return [[
                'text' => [...$introLines, ['Aucune donnee ne correspond aux criteres selectionnes.', 8]],
                'headers' => [],
                'rows' => [],
            ]];
        }

        $firstPageTextHeight = $this->pdfLinesHeight($introLines);
        $rowHeight = 32;
        $headerHeight = 34;
        $headerBand = $withLogo ? 118 : 96;
        $usable = 595 - $headerBand - 48;
        $firstPageRows = max(1, (int) floor(($usable - $firstPageTextHeight - $headerHeight - 24) / $rowHeight));
        $nextPageRows = 11;
        $pages = [];
        $offset = 0;

        $pages[] = [
            'text' => $introLines,
            'headers' => $headers,
            'rows' => array_slice($rows, 0, $firstPageRows),
        ];
        $offset += $firstPageRows;

        while ($offset < count($rows)) {
            $pages[] = [
                'text' => [['Suite - '.$title, 14, 'center', 'bold'], ['', 8]],
                'headers' => $headers,
                'rows' => array_slice($rows, $offset, $nextPageRows),
            ];
            $offset += $nextPageRows;
        }

        return $pages;
    }

    private function pdfLinesHeight(array $lines): int
    {
        return collect($lines)->sum(function ($line) {
            $text = (string) ($line[0] ?? '');
            $size = (float) ($line[1] ?? 8);

            if ($text === '') {
                return (int) max(8, $size);
            }

            if ($size >= 16) {
                return 22;
            }

            if ($size >= 11) {
                return 16;
            }

            return 13;
        });
    }

    private function pdfColumnWidths(array $headers): array
    {
        $weights = collect($headers)->map(function ($header) {
            return match ($header) {
                'Nom' => 1.45,
                'Fonction', 'Departement', 'Localisation', 'Projet', 'Email', 'Contact urgence' => 1.2,
                'Matricule', 'Superviseur', 'Contrat' => 1.05,
                'Telephone', 'Embauche' => 0.88,
                'Statut' => 0.75,
                default => 1.0,
            };
        });
        $totalWeight = max(1, $weights->sum());

        return $weights->map(fn ($weight) => (770 * $weight) / $totalWeight)->all();
    }

    /**
     * @param  array{org: string, system: string, phones: list<string>, emails: list<string>}  $contacts
     */
    private function pdfPageContent(
        array $lines,
        int $page,
        int $totalPages,
        array $headers = [],
        array $rows = [],
        array $contacts = [],
        string $generationLocation = 'Non precisee',
        bool $withLogo = false,
    ): string {
        $content = "0.043 0.153 0.282 rg 0 500 842 95 re f\n";
        $content .= "0.18 0.49 0.36 rg 0 496 842 4 re f\n";

        if ($withLogo) {
            $content .= "q 58 0 0 58 42 520 cm /Im1 Do Q\n";
            $textX = 112;
        } else {
            $content .= "1 1 1 rg 42 528 52 40 re f\n";
            $content .= "0.11 0.31 0.53 rg\n";
            $content .= "BT /F1 14 Tf 56 542 Td (F) Tj ET\n";
            $textX = 106;
        }

        $content .= "1 1 1 rg\n";
        $content .= 'BT /F2 14 Tf '.$textX.' 558 Td ('.$this->pdfText($contacts['system'] ?? 'FACOM MIS').") Tj ET\n";
        $content .= 'BT /F1 8.5 Tf '.$textX.' 545 Td ('.$this->pdfText($contacts['org'] ?? 'Fondation Actions Communes').") Tj ET\n";

        $phoneLine = 'Tel. '.implode('  /  ', $contacts['phones'] ?? ExportBranding::PHONES);
        $emailLine = 'Email '.implode('  /  ', $contacts['emails'] ?? ExportBranding::EMAILS);
        $content .= 'BT /F1 8 Tf '.$textX.' 529 Td ('.$this->pdfText($phoneLine).") Tj ET\n";
        $content .= 'BT /F1 8 Tf '.$textX.' 517 Td ('.$this->pdfText($emailLine).") Tj ET\n";
        $content .= 'BT /F1 8 Tf 500 558 Td ('.$this->pdfText('Localisation: '.$generationLocation).") Tj ET\n";
        $content .= "BT /F2 8 Tf 500 545 Td (Contacts FACOM) Tj ET\n";

        $content .= "0.97 0.98 1 rg 36 42 770 442 re f\n";
        $content .= "0.82 0.87 0.93 RG 36 42 770 442 re S\n";
        $content .= "0.12 0.16 0.28 rg\n";

        $y = 468;
        foreach ($lines as $line) {
            $text = (string) ($line[0] ?? '');
            $size = (float) ($line[1] ?? 8);
            $align = $line[2] ?? 'left';
            $weight = $line[3] ?? ($size >= 11 ? 'bold' : 'regular');
            $font = $weight === 'bold' ? '/F2' : '/F1';

            if ($text === '') {
                $y -= max(8, (int) $size);
                continue;
            }

            $x = $align === 'center' ? $this->pdfCenteredX($text, $size) : 42;
            $content .= 'BT '.$font.' '.$size.' Tf '.$x.' '.$y.' Td ('.$this->pdfText($text).") Tj ET\n";
            $y -= $size >= 16 ? 22 : ($size >= 11 ? 16 : 13);
        }

        if (! empty($headers)) {
            $content .= $this->pdfTableContent($headers, $rows, 42, $y - 4);
        }

        $content .= "0.39 0.45 0.55 rg\n";
        $content .= 'BT /F1 7.5 Tf 42 24 Td ('.$this->pdfText($this->exportFooterText().' - Page '.$page.' / '.$totalPages).") Tj ET\n";

        return $content;
    }

    private function exportFooterText(): string
    {
        return ExportBranding::footerText();
    }

    private function pdfTableContent(array $headers, array $rows, int $x, int $topY): string
    {
        $widths = $this->pdfColumnWidths($headers);
        $content = $this->pdfTableRowContent($headers, $widths, $x, $topY, 34, true);
        $y = $topY - 34;

        foreach ($rows as $index => $row) {
            $content .= $this->pdfTableRowContent($row, $widths, $x, $y, 32, false, $index % 2 === 1);
            $y -= 32;
        }

        return $content;
    }

    private function pdfTableRowContent(array $values, array $widths, int $x, int $topY, int $height, bool $isHeader = false, bool $alternate = false): string
    {
        $content = '';
        $cursorX = $x;
        foreach ($widths as $index => $width) {
            $fill = $isHeader ? '0.11 0.31 0.53 rg' : ($alternate ? '0.96 0.98 1 rg' : '1 1 1 rg');
            $stroke = $isHeader ? '0.09 0.25 0.44 RG' : '0.84 0.88 0.93 RG';
            $content .= $fill.' '.$cursorX.' '.($topY - $height).' '.$width.' '.$height." re f\n";
            $content .= $stroke.' '.$cursorX.' '.($topY - $height).' '.$width.' '.$height." re S\n";

            $value = trim(preg_replace('/\s+/', ' ', (string) ($values[$index] ?? '')));
            $fontSize = $isHeader ? 8.2 : 8.6;
            $font = $isHeader ? '/F2' : '/F1';
            $limit = max(4, (int) floor(($width - 8) / ($fontSize * 0.48)));
            $text = Str::limit($value, $limit, '');
            $textColor = $isHeader ? '1 1 1 rg' : '0.12 0.16 0.28 rg';
            $textY = $topY - (int) round($height * 0.62);
            $content .= $textColor."\n";
            $content .= 'BT '.$font.' '.$fontSize.' Tf '.($cursorX + 5).' '.$textY.' Td ('.$this->pdfText($text).") Tj ET\n";
            $cursorX += $width;
        }

        return $content;
    }

    private function pdfCenteredX(string $text, float $fontSize): int
    {
        $text = iconv('UTF-8', 'ASCII//TRANSLIT//IGNORE', $text) ?: $text;
        $estimatedWidth = min(760, strlen($text) * $fontSize * 0.48);

        return (int) max(42, round((842 - $estimatedWidth) / 2));
    }

    private function pdfText(string $value): string
    {
        $value = iconv('UTF-8', 'ASCII//TRANSLIT//IGNORE', $value) ?: $value;

        return str_replace(['\\', '(', ')'], ['\\\\', '\\(', '\\)'], $value);
    }

    private function authorizeMenu(Request $request, string $menuKey, string $ability): void
    {
        abort_unless($request->user()?->canAccess($menuKey, $ability), 403, 'Acces refuse.');
    }

}
