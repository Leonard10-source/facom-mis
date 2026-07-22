<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\Beneficiary;
use App\Models\BeneficiaryDocument;
use App\Models\Household;
use App\Models\VulnerabilityCategory;
use App\Support\AuthorizesMenuAccess;
use App\Support\AssertsVisibleRelations;
use App\Support\PaginatesLists;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class BeneficiaryController extends Controller
{
    use AuthorizesMenuAccess;
    use AssertsVisibleRelations;
    use PaginatesLists;

    public function summary(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'beneficiaries', 'read');

        $query = Beneficiary::query()->visibleFor($request->user());
        $householdQuery = Household::query()->when(
            ! $request->user()->isGlobalAdmin(),
            fn ($builder) => $builder->where('location_id', $request->user()->location_id),
        );
        $documentQuery = BeneficiaryDocument::query()
            ->whereHas('beneficiary', fn ($builder) => $builder->visibleFor($request->user()));

        $total = (clone $query)->count();
        $withConsent = (clone $query)->where('consent_status', 'granted')->count();
        $pendingConsent = (clone $query)->where('consent_status', 'pending')->count();
        $refusedConsent = (clone $query)->whereIn('consent_status', ['refused', 'withdrawn'])->count();
        $withProject = (clone $query)->whereNotNull('project_id')->count();
        $withVulnerabilities = (clone $query)->whereHas('vulnerabilities')->count();
        $pendingDocuments = (clone $documentQuery)->where('validation_status', 'pending')->count();
        $householdsTotal = (clone $householdQuery)->count();

        $byCategory = (clone $query)
            ->selectRaw('category, count(*) as total')
            ->groupBy('category')
            ->orderBy('category')
            ->get()
            ->map(fn ($row) => ['category' => $row->category, 'total' => (int) $row->total]);

        $byLocation = (clone $query)
            ->leftJoin('locations', 'locations.id', '=', 'beneficiaries.location_id')
            ->selectRaw("COALESCE(locations.name, 'Non affecte') as location_label, count(*) as total")
            ->groupBy('location_label')
            ->orderBy('location_label')
            ->get()
            ->map(fn ($row) => ['location' => $row->location_label, 'total' => (int) $row->total]);

        $pendingConsentList = (clone $query)
            ->with('location', 'project')
            ->where('consent_status', 'pending')
            ->latest()
            ->limit(12)
            ->get();

        $pendingDocumentsList = (clone $documentQuery)
            ->with('beneficiary.location')
            ->where('validation_status', 'pending')
            ->latest()
            ->limit(12)
            ->get();

        return response()->json([
            'summary' => [
                'beneficiaries_total' => $total,
                'consent_granted' => $withConsent,
                'consent_pending' => $pendingConsent,
                'consent_refused' => $refusedConsent,
                'with_project' => $withProject,
                'with_vulnerabilities' => $withVulnerabilities,
                'pending_documents' => $pendingDocuments,
                'households_total' => $householdsTotal,
            ],
            'statistics' => [
                'by_category' => $byCategory,
                'by_location' => $byLocation,
                'pending_consent' => $pendingConsentList,
                'pending_documents' => $pendingDocumentsList,
            ],
            'vulnerability_categories' => VulnerabilityCategory::query()->orderBy('name')->get(),
        ]);
    }

    public function index(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'beneficiaries', 'read');
        $query = Beneficiary::query()
            ->with('location', 'household', 'project', 'vulnerabilities', 'documents')
            ->withCount('documents', 'vulnerabilities')
            ->visibleFor($request->user());

        if ($consent = $request->query('consent_status')) {
            $query->where('consent_status', $consent);
        }

        if ($request->boolean('with_vulnerabilities')) {
            $query->whereHas('vulnerabilities');
        }

        if ($category = $request->query('category')) {
            $query->where('category', $category);
        }

        $this->applyListFilters(
            $query,
            $request,
            ['first_name', 'last_name', 'unique_code', 'phone', 'id_document_number'],
            ['created_at', 'updated_at', 'workflow_status', 'first_name', 'last_name', 'unique_code', 'consent_status'],
            'created_at',
        );

        $beneficiaries = $query->paginate($this->listLimit($request));

        return response()->json([
            'beneficiaries' => $beneficiaries->items(),
            'pagination' => $this->paginationMeta($beneficiaries),
            'meta' => $this->paginationMeta($beneficiaries),
            'vulnerability_categories' => VulnerabilityCategory::query()->orderBy('name')->get(),
        ]);
    }

    public function show(Request $request, Beneficiary $beneficiary): JsonResponse
    {
        $this->authorizeBeneficiary($request, $beneficiary, 'read');

        AuditLog::record($request, 'beneficiary.view', $beneficiary);

        return response()->json([
            'beneficiary' => $beneficiary->load([
                'location',
                'household',
                'project',
                'vulnerabilities',
                'documents',
                'interventions' => fn ($query) => $query->latest('intervention_date')->limit(20),
            ]),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'beneficiaries', 'create');

        $data = $this->beneficiaryData($request);
        $vulnerabilityIds = $data['vulnerability_category_ids'] ?? [];
        unset($data['vulnerability_category_ids']);

        $data['unique_code'] = $data['unique_code'] ?? $this->beneficiaryCode();
        $data['location_id'] = $request->user()->isGlobalAdmin() ? $data['location_id'] : $request->user()->location_id;

        $beneficiary = Beneficiary::query()->create($data);
        $beneficiary->vulnerabilities()->sync($vulnerabilityIds);

        AuditLog::record($request, 'beneficiary.create', $beneficiary);

        return response()->json(['beneficiary' => $beneficiary->load('location', 'household', 'project', 'vulnerabilities')], 201);
    }

    public function update(Request $request, Beneficiary $beneficiary): JsonResponse
    {
        $this->authorizeBeneficiary($request, $beneficiary, 'update');

        $data = $this->beneficiaryData($request, $beneficiary);
        $vulnerabilityIds = $data['vulnerability_category_ids'] ?? null;
        unset($data['vulnerability_category_ids']);

        $data['location_id'] = $request->user()->isGlobalAdmin() ? $data['location_id'] : $beneficiary->location_id;

        $beneficiary->update($data);
        if (is_array($vulnerabilityIds)) {
            $beneficiary->vulnerabilities()->sync($vulnerabilityIds);
        }
        AuditLog::record($request, 'beneficiary.update', $beneficiary);

        return response()->json(['beneficiary' => $beneficiary->load('location', 'household', 'project', 'vulnerabilities', 'documents')]);
    }

    public function destroy(Request $request, Beneficiary $beneficiary): JsonResponse
    {
        $this->authorizeBeneficiary($request, $beneficiary, 'delete');
        AuditLog::record($request, 'beneficiary.delete', $beneficiary);
        $beneficiary->delete();

        return response()->json(['message' => 'Beneficiaire supprime.']);
    }

    public function indexHouseholds(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'beneficiaries', 'read');

        $query = Household::query()
            ->with('location')
            ->withCount('beneficiaries')
            ->when(
                ! $request->user()->isGlobalAdmin(),
                fn ($builder) => $builder->where('location_id', $request->user()->location_id),
            );

        $this->applyListFilters(
            $query,
            $request,
            ['household_code', 'head_name', 'address'],
            ['created_at', 'size', 'vulnerability_score', 'head_name'],
            'created_at',
        );

        $households = $query->paginate($this->listLimit($request));

        return response()->json([
            'households' => $households->items(),
            'pagination' => $this->paginationMeta($households),
            'meta' => $this->paginationMeta($households),
        ]);
    }

    public function storeHousehold(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'beneficiaries', 'create');

        $data = $request->validate([
            'location_id' => ['required', 'exists:locations,id'],
            'head_name' => ['required', 'string', 'max:180'],
            'size' => ['nullable', 'integer', 'min:1', 'max:100'],
            'address' => ['nullable', 'string', 'max:255'],
            'gps_latitude' => ['nullable', 'numeric', 'between:-90,90'],
            'gps_longitude' => ['nullable', 'numeric', 'between:-180,180'],
            'vulnerability_score' => ['nullable', 'integer', 'between:0,100'],
            'workflow_status' => ['nullable', Rule::in(['draft', 'submitted', 'validated', 'approved'])],
        ]);

        $data['household_code'] = 'HH-'.now()->format('Ymd').'-'.Str::upper(Str::random(4));
        $data['location_id'] = $request->user()->isGlobalAdmin() ? $data['location_id'] : $request->user()->location_id;
        $data['size'] = $data['size'] ?? 1;
        $data['vulnerability_score'] = $data['vulnerability_score'] ?? 0;
        $data['workflow_status'] = $data['workflow_status'] ?? 'draft';

        $household = Household::query()->create($data);
        AuditLog::record($request, 'household.create', $household);

        return response()->json(['household' => $household->load('location')], 201);
    }

    public function indexDocuments(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'beneficiaries', 'read');

        $query = BeneficiaryDocument::query()
            ->with('beneficiary.location', 'beneficiary.project')
            ->whereHas('beneficiary', fn ($builder) => $builder->visibleFor($request->user()));

        if ($status = $request->query('validation_status')) {
            $query->where('validation_status', $status);
        }

        $this->applyListFilters(
            $query,
            $request,
            ['document_type', 'original_name', 'validation_status'],
            ['created_at', 'validation_status', 'document_type'],
            'created_at',
        );

        $documents = $query->paginate($this->listLimit($request));

        return response()->json([
            'documents' => $documents->items(),
            'pagination' => $this->paginationMeta($documents),
            'meta' => $this->paginationMeta($documents),
        ]);
    }

    public function documents(Request $request, Beneficiary $beneficiary): JsonResponse
    {
        $this->authorizeBeneficiary($request, $beneficiary, 'read');

        return response()->json([
            'documents' => $beneficiary->documents()->latest()->get(),
        ]);
    }

    public function storeDocument(Request $request, Beneficiary $beneficiary): JsonResponse
    {
        $this->authorizeBeneficiary($request, $beneficiary, 'update');

        $data = $request->validate([
            'document_type' => ['required', 'string', 'max:100'],
            'file' => ['required', 'file', 'max:10240', 'mimes:jpg,jpeg,png,pdf,doc,docx'],
        ]);

        $file = $request->file('file');
        $data['file_path'] = $file->store('beneficiary-documents/'.$beneficiary->id, 'local');
        $data['original_name'] = $file->getClientOriginalName();
        $data['validation_status'] = 'pending';

        unset($data['file']);

        $document = $beneficiary->documents()->create($data);

        AuditLog::record($request, 'beneficiary_document.create', $document);

        return response()->json(['document' => $document], 201);
    }

    public function validateDocument(Request $request, BeneficiaryDocument $document): JsonResponse
    {
        $this->authorizeMenu($request, 'beneficiaries', 'approve');
        $this->authorizeBeneficiary($request, $document->beneficiary, 'read');

        $data = $request->validate([
            'validation_status' => ['required', Rule::in(['validated', 'rejected', 'pending'])],
        ]);

        $document->update(['validation_status' => $data['validation_status']]);
        AuditLog::record($request, 'beneficiary_document.validate', $document, $data);

        return response()->json(['document' => $document->refresh()->load('beneficiary')]);
    }

    public function destroyDocument(Request $request, BeneficiaryDocument $document): JsonResponse
    {
        $this->authorizeBeneficiary($request, $document->beneficiary, 'update');
        AuditLog::record($request, 'beneficiary_document.delete', $document);
        $document->delete();

        return response()->json(['message' => 'Document supprime.']);
    }

    public function downloadDocument(Request $request, BeneficiaryDocument $document)
    {
        $this->authorizeBeneficiary($request, $document->beneficiary, 'read');

        abort_unless(Storage::disk('local')->exists($document->file_path), 404, 'Fichier introuvable.');

        return Storage::disk('local')->download($document->file_path, $document->original_name);
    }

    private function beneficiaryData(Request $request, ?Beneficiary $beneficiary = null): array
    {
        $data = $request->validate([
            'unique_code' => ['nullable', 'string', 'max:80', Rule::unique('beneficiaries', 'unique_code')->ignore($beneficiary)],
            'household_id' => ['nullable', 'exists:households,id'],
            'location_id' => ['required', 'exists:locations,id'],
            'project_id' => ['nullable', 'exists:projects,id'],
            'category' => ['required', Rule::in(['individual', 'household', 'group'])],
            'first_name' => ['required', 'string', 'max:120'],
            'last_name' => ['required', 'string', 'max:120'],
            'gender' => ['nullable', 'string', 'max:30'],
            'birth_date' => ['nullable', 'date'],
            'phone' => ['nullable', 'string', 'max:80'],
            'id_document_number' => ['nullable', 'string', 'max:120'],
            'gps_latitude' => ['nullable', 'numeric', 'between:-90,90'],
            'gps_longitude' => ['nullable', 'numeric', 'between:-180,180'],
            'consent_status' => ['required', Rule::in(['pending', 'granted', 'refused', 'withdrawn'])],
            'workflow_status' => ['nullable', Rule::in(['draft', 'submitted'])],
            'vulnerability_category_ids' => ['nullable', 'array'],
            'vulnerability_category_ids.*' => ['exists:vulnerability_categories,id'],
        ]);

        $this->assertVisibleProject($request->user(), isset($data['project_id']) ? (int) $data['project_id'] : null);
        $this->assertVisibleHousehold($request->user(), isset($data['household_id']) ? (int) $data['household_id'] : null);

        $data = $this->constrainWorkflowStatus($data, $beneficiary?->workflow_status);

        return $data;
    }

    private function authorizeBeneficiary(Request $request, Beneficiary $beneficiary, string $ability): void
    {
        $this->authorizeMenu($request, 'beneficiaries', $ability);
        abort_if(! $request->user()->isGlobalAdmin() && $beneficiary->location_id !== $request->user()->location_id, 403, 'Localisation non autorisee.');
    }

    private function beneficiaryCode(): string
    {
        return 'BEN-'.now()->format('Ymd').'-'.Str::upper(Str::random(6));
    }
}
