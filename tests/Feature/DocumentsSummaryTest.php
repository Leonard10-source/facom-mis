<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class DocumentsSummaryTest extends TestCase
{
    public function test_super_admin_can_view_documents_summary(): void
    {
        $user = User::query()->where('email', 'superadmin@facom.org')->firstOrFail();

        $this->actingAs($user)
            ->getJson('/api/v1/documents/summary')
            ->assertOk()
            ->assertJsonStructure([
                'folders',
                'documents',
                'summary' => [
                    'folders_total',
                    'documents_total',
                    'pending_documents',
                    'validated_documents',
                    'expired_documents',
                    'expiring_soon',
                    'restricted_documents',
                ],
                'statistics' => [
                    'by_module',
                    'by_confidentiality',
                    'pending_documents',
                    'expiring_soon',
                ],
            ]);
    }

    public function test_super_admin_can_create_folder_upload_validate_and_list_documents(): void
    {
        Storage::fake('local');
        $user = User::query()->where('email', 'superadmin@facom.org')->firstOrFail();
        $suffix = now()->format('His');

        $folderId = $this->actingAs($user)
            ->postJson('/api/v1/documents/folders', [
                'name' => 'Dossier GED '.$suffix,
                'module_key' => 'documents',
                'description' => 'Classement test ONG',
            ])
            ->assertCreated()
            ->json('folder.id');

        $file = UploadedFile::fake()->create('rapport-'.$suffix.'.pdf', 120, 'application/pdf');

        $documentId = $this->actingAs($user)
            ->post('/api/v1/documents', [
                'title' => 'Rapport mensuel '.$suffix,
                'document_type' => 'rapport',
                'confidentiality' => 'internal',
                'document_folder_id' => $folderId,
                'module_key' => 'documents',
                'file' => $file,
            ], ['Accept' => 'application/json'])
            ->assertCreated()
            ->assertJsonPath('document.validation_status', 'pending')
            ->json('document.id');

        $this->actingAs($user)
            ->getJson('/api/v1/documents?validation_status=pending&search='.$suffix)
            ->assertOk()
            ->assertJsonFragment(['id' => $documentId]);

        $this->actingAs($user)
            ->getJson('/api/v1/documents/folders?search='.$suffix)
            ->assertOk()
            ->assertJsonFragment(['id' => $folderId]);

        $this->actingAs($user)
            ->postJson("/api/v1/documents/{$documentId}/validate", [
                'decision' => 'validated',
                'comments' => 'Conforme aux standards FACOM.',
            ])
            ->assertOk()
            ->assertJsonPath('document.validation_status', 'validated');

        $this->actingAs($user)
            ->get("/api/v1/documents/{$documentId}/download")
            ->assertOk();

        $this->actingAs($user)
            ->get('/api/v1/exports/documents/excel')
            ->assertOk()
            ->assertHeader('content-type', 'application/vnd.ms-excel; charset=UTF-8');
    }
}
