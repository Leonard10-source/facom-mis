<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\DocumentFolder;
use App\Models\DocumentValidation;
use App\Models\ManagedDocument;
use App\Support\AuthorizesMenuAccess;
use App\Support\AssertsVisibleRelations;
use App\Support\PaginatesLists;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class DocumentsController extends Controller
{
    use AuthorizesMenuAccess;
    use AssertsVisibleRelations;
    use PaginatesLists;

    public function summary(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'documents', 'read');

        $folderQuery = DocumentFolder::query()->visibleFor($request->user());
        $documentQuery = ManagedDocument::query()->visibleFor($request->user());
        $foldersTotal = (clone $folderQuery)->count();
        $documentsTotal = (clone $documentQuery)->count();
        $pendingDocuments = (clone $documentQuery)->where('validation_status', 'pending')->count();
        $validatedDocuments = (clone $documentQuery)->where('validation_status', 'validated')->count();
        $expiredDocumentsCount = (clone $documentQuery)->whereNotNull('expires_at')->whereDate('expires_at', '<', now()->toDateString())->count();
        $expiringSoonCount = (clone $documentQuery)
            ->whereNotNull('expires_at')
            ->whereDate('expires_at', '>=', now()->toDateString())
            ->whereDate('expires_at', '<=', now()->addDays(30)->toDateString())
            ->count();
        $restrictedDocumentsCount = (clone $documentQuery)
            ->whereIn('confidentiality', ['confidential', 'restricted'])
            ->count();

        $folders = (clone $folderQuery)->with('location')->latest()->limit($this->listLimit($request))->get();
        $documents = (clone $documentQuery)->with('folder', 'location', 'validations.validator')->latest()->limit($this->listLimit($request))->get();
        $pendingList = (clone $documentQuery)->with('folder', 'location')->where('validation_status', 'pending')->latest()->limit(12)->get();
        $expiringSoonList = (clone $documentQuery)
            ->with('folder', 'location')
            ->whereNotNull('expires_at')
            ->whereDate('expires_at', '>=', now()->toDateString())
            ->whereDate('expires_at', '<=', now()->addDays(30)->toDateString())
            ->orderBy('expires_at')
            ->limit(12)
            ->get();

        $byModule = (clone $documentQuery)
            ->selectRaw("COALESCE(NULLIF(module_key, ''), 'Transversal') as module_label, count(*) as total")
            ->groupBy('module_label')
            ->orderBy('module_label')
            ->get()
            ->map(fn ($row) => ['module' => $row->module_label, 'total' => (int) $row->total]);
        $byConfidentiality = (clone $documentQuery)
            ->selectRaw('confidentiality, count(*) as total')
            ->groupBy('confidentiality')
            ->orderBy('confidentiality')
            ->get()
            ->map(fn ($row) => ['confidentiality' => $row->confidentiality, 'total' => (int) $row->total]);

        return response()->json([
            'folders' => $folders,
            'documents' => $documents,
            'summary' => [
                'folders_total' => $foldersTotal,
                'documents_total' => $documentsTotal,
                'pending_documents' => $pendingDocuments,
                'validated_documents' => $validatedDocuments,
                'expired_documents' => $expiredDocumentsCount,
                'expiring_soon' => $expiringSoonCount,
                'restricted_documents' => $restrictedDocumentsCount,
            ],
            'statistics' => [
                'by_module' => $byModule,
                'by_confidentiality' => $byConfidentiality,
                'pending_documents' => $pendingList,
                'expiring_soon' => $expiringSoonList,
            ],
        ]);
    }

    public function indexDocuments(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'documents', 'read');

        $query = ManagedDocument::query()
            ->with('folder', 'location', 'validations.validator')
            ->visibleFor($request->user());

        if ($status = $request->query('validation_status')) {
            $query->where('validation_status', $status);
        }

        if ($confidentiality = $request->query('confidentiality')) {
            $query->where('confidentiality', $confidentiality);
        }

        if ($folderId = $request->query('document_folder_id')) {
            $query->where('document_folder_id', $folderId);
        }

        if ($request->boolean('expiring_soon')) {
            $query->whereNotNull('expires_at')
                ->whereDate('expires_at', '>=', now()->toDateString())
                ->whereDate('expires_at', '<=', now()->addDays(30)->toDateString());
        }

        if ($request->boolean('expired')) {
            $query->whereNotNull('expires_at')->whereDate('expires_at', '<', now()->toDateString());
        }

        if ($request->boolean('restricted')) {
            $query->whereIn('confidentiality', ['confidential', 'restricted']);
        }

        $this->applyListFilters(
            $query,
            $request,
            ['title', 'reference', 'document_type', 'module_key', 'original_name', 'validation_status', 'confidentiality'],
            ['created_at', 'updated_at', 'title', 'expires_at', 'validation_status', 'confidentiality'],
            'created_at',
        );

        $documents = $query->paginate($this->listLimit($request));

        return response()->json([
            'documents' => $documents->items(),
            'pagination' => $this->paginationMeta($documents),
            'meta' => $this->paginationMeta($documents),
        ]);
    }

    public function indexFolders(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'documents', 'read');

        $query = DocumentFolder::query()
            ->with('location')
            ->withCount('documents')
            ->visibleFor($request->user());

        $this->applyListFilters(
            $query,
            $request,
            ['name', 'code', 'module_key', 'description'],
            ['created_at', 'updated_at', 'name', 'code'],
            'created_at',
        );

        $folders = $query->paginate($this->listLimit($request));

        return response()->json([
            'folders' => $folders->items(),
            'pagination' => $this->paginationMeta($folders),
            'meta' => $this->paginationMeta($folders),
        ]);
    }

    public function storeFolder(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'documents', 'create');

        $data = $request->validate([
            'location_id' => ['nullable', 'exists:locations,id'],
            'name' => ['required', 'string', 'max:180'],
            'module_key' => ['nullable', 'string', 'max:80'],
            'description' => ['nullable', 'string'],
        ]);

        $data['code'] = 'FOL-'.now()->format('Ymd').'-'.Str::upper(Str::random(4));
        $data['location_id'] = $request->user()->isGlobalAdmin() ? ($data['location_id'] ?? $request->user()->location_id) : $request->user()->location_id;
        $folder = DocumentFolder::query()->create($data);
        AuditLog::record($request, 'document_folder.create', $folder);

        return response()->json(['folder' => $folder->load('location')], 201);
    }

    public function storeDocument(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'documents', 'create');

        $data = $request->validate([
            'document_folder_id' => ['nullable', 'exists:document_folders,id'],
            'location_id' => ['nullable', 'exists:locations,id'],
            'title' => ['required', 'string', 'max:220'],
            'document_type' => ['required', 'string', 'max:100'],
            'module_key' => ['nullable', 'string', 'max:80'],
            'related_type' => ['nullable', 'string', 'max:120'],
            'related_id' => ['nullable', 'integer', 'min:1'],
            'confidentiality' => ['required', Rule::in(['public', 'internal', 'confidential', 'restricted'])],
            'expires_at' => ['nullable', 'date', 'after_or_equal:today'],
            'file' => ['required', 'file', 'max:20480', 'mimes:pdf,doc,docx,xls,xlsx,jpg,jpeg,png,csv,txt'],
        ]);

        if (! blank($data['document_folder_id'] ?? null)) {
            DocumentFolder::query()->visibleFor($request->user())->findOrFail($data['document_folder_id']);
        }

        $file = $request->file('file');
        $data['reference'] = 'DOC-'.now()->format('Ymd').'-'.Str::upper(Str::random(5));
        $data['location_id'] = $request->user()->isGlobalAdmin() ? ($data['location_id'] ?? $request->user()->location_id) : $request->user()->location_id;
        $data['file_path'] = $file->store('managed-documents', 'local');
        $data['original_name'] = $file->getClientOriginalName();
        $data['mime_type'] = $file->getMimeType();
        $data['file_size'] = $file->getSize();
        $data['validation_status'] = 'pending';
        unset($data['file']);

        $document = ManagedDocument::query()->create($data);
        AuditLog::record($request, 'managed_document.create', $document);

        return response()->json(['document' => $document->load('folder', 'location')], 201);
    }

    public function validateDocument(Request $request, ManagedDocument $document): JsonResponse
    {
        $this->authorizeMenu($request, 'documents', 'approve');
        abort_unless(ManagedDocument::query()->visibleFor($request->user())->whereKey($document->id)->exists(), 403, 'Document non autorise.');

        $data = $request->validate([
            'decision' => ['required', Rule::in(['validated', 'rejected', 'archived'])],
            'comments' => ['nullable', 'string'],
        ]);

        $validation = DocumentValidation::query()->create([
            'managed_document_id' => $document->id,
            'validated_by' => $request->user()->id,
            'decision' => $data['decision'],
            'comments' => $data['comments'] ?? null,
            'validated_at' => now(),
        ]);
        $document->update(['validation_status' => $data['decision']]);
        AuditLog::record($request, 'managed_document.validate', $document, ['decision' => $data['decision']]);

        return response()->json(['document' => $document->load('folder', 'location', 'validations.validator'), 'validation' => $validation]);
    }

    public function downloadDocument(Request $request, ManagedDocument $document)
    {
        $this->authorizeMenu($request, 'documents', 'read');
        abort_unless(ManagedDocument::query()->visibleFor($request->user())->whereKey($document->id)->exists(), 403, 'Document non autorise.');

        if (in_array($document->confidentiality, ['confidential', 'restricted'], true)) {
            abort_unless(
                $request->user()->role === 'Super Admin' || $request->user()->canAccess('documents', 'approve'),
                403,
                'Telechargement refuse pour ce niveau de confidentialite.',
            );
        }

        AuditLog::record($request, 'managed_document.download', $document);

        abort_unless(Storage::disk('local')->exists($document->file_path), 404, 'Fichier introuvable.');

        return Storage::disk('local')->download($document->file_path, $document->original_name ?: $document->reference);
    }
}
