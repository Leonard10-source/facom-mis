<?php

namespace Tests\Feature;

use App\Models\Beneficiary;
use App\Models\CommunityFeedback;
use App\Models\CommunicationMessage;
use App\Models\ApprovalRequest;
use App\Models\CriticalAlert;
use App\Models\InternalAnnouncement;
use App\Models\Location;
use App\Models\MessageRecipient;
use App\Models\Menu;
use App\Models\MobileDevice;
use App\Models\NotificationRule;
use App\Models\Permission;
use App\Models\Project;
use App\Models\WorkflowDefinition;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class SecurityP0Test extends TestCase
{
    public function test_login_is_rate_limited_after_five_failures(): void
    {
        for ($attempt = 1; $attempt <= 5; $attempt++) {
            $this->withServerVariables(['REMOTE_ADDR' => '10.90.0.10'])
                ->postJson('/api/login', [
                    'email' => 'missing-user@example.org',
                    'password' => 'WrongPassword!123',
                ])
                ->assertStatus(422);
        }

        $this->withServerVariables(['REMOTE_ADDR' => '10.90.0.10'])
            ->postJson('/api/login', [
                'email' => 'missing-user@example.org',
                'password' => 'WrongPassword!123',
            ])
            ->assertStatus(429);
    }

    public function test_dashboard_requires_dashboard_read_permission(): void
    {
        $user = $this->makeUser('No Access');

        $this->actingAs($user)
            ->getJson('/api/v1/dashboard')
            ->assertForbidden();
    }

    public function test_module_export_requires_export_permission(): void
    {
        $user = $this->makeUser('Agent');
        $menu = Menu::query()->where('key', 'hr')->firstOrFail();

        Permission::query()->updateOrCreate(
            ['user_id' => $user->id, 'menu_id' => $menu->id, 'role' => null],
            [
                'can_create' => false,
                'can_read' => true,
                'can_update' => false,
                'can_delete' => false,
                'can_approve' => false,
                'can_export' => false,
            ],
        );

        $this->actingAs($user)
            ->get('/api/v1/exports/hr/excel')
            ->assertForbidden();
    }

    public function test_program_summary_csv_requires_project_export_permission(): void
    {
        $user = $this->makeUser('Agent');
        $menu = Menu::query()->where('key', 'projects')->firstOrFail();

        Permission::query()->updateOrCreate(
            ['user_id' => $user->id, 'menu_id' => $menu->id, 'role' => null],
            [
                'can_create' => false,
                'can_read' => true,
                'can_update' => false,
                'can_delete' => false,
                'can_approve' => false,
                'can_export' => false,
            ],
        );

        $this->actingAs($user)
            ->get('/api/v1/reports/program-summary/export.csv')
            ->assertForbidden();
    }

    public function test_beneficiary_document_rejects_client_supplied_file_path(): void
    {
        $user = User::query()->where('email', 'superadmin@facom.org')->firstOrFail();
        $beneficiary = Beneficiary::query()->create([
            'unique_code' => 'BEN-SEC-'.uniqid(),
            'location_id' => $user->location_id,
            'category' => 'individual',
            'first_name' => 'Security',
            'last_name' => 'Upload',
            'consent_status' => 'pending',
            'workflow_status' => 'draft',
        ]);

        $this->actingAs($user)
            ->postJson("/api/v1/beneficiaries/{$beneficiary->id}/documents", [
                'document_type' => 'identity',
                'file_path' => '../../.env',
                'validation_status' => 'pending',
            ])
            ->assertUnprocessable();
    }

    public function test_feedback_assignment_is_scoped_to_user_location(): void
    {
        $siteA = $this->makeLocation('SEC-A');
        $siteB = $this->makeLocation('SEC-B');
        $manager = $this->makeUser('Manager', $siteA);
        $assignee = $this->makeUser('Agent', $siteA);
        $feedback = CommunityFeedback::query()->create([
            'location_id' => $siteB->id,
            'case_number' => 'FB-SEC-'.uniqid(),
            'feedback_type' => 'complaint',
            'priority' => 'high',
            'status' => 'open',
            'summary' => 'Feedback hors perimetre',
            'received_at' => now(),
        ]);

        $this->actingAs($manager)
            ->postJson("/api/v1/feedback/cases/{$feedback->id}/assign", [
                'assigned_to' => $assignee->id,
            ])
            ->assertForbidden();
    }

    public function test_notification_recipient_is_scoped_to_rule_location(): void
    {
        $siteA = $this->makeLocation('SEC-NTA');
        $siteB = $this->makeLocation('SEC-NTB');
        $manager = $this->makeUser('Manager', $siteA);
        $rule = NotificationRule::query()->create([
            'location_id' => $siteB->id,
            'module_key' => 'finance',
            'rule_name' => 'Alerte hors perimetre',
            'trigger_event' => 'budget.exceeded',
            'severity' => 'critical',
            'channels' => ['in_app'],
            'is_active' => true,
        ]);

        $this->actingAs($manager)
            ->postJson("/api/v1/notifications/rules/{$rule->id}/recipients", [
                'recipient_type' => 'external',
                'recipient_name' => 'Contact externe',
                'email' => 'external@example.org',
            ])
            ->assertForbidden();
    }

    public function test_workflow_step_is_scoped_to_definition_location(): void
    {
        $siteA = $this->makeLocation('SEC-WFA');
        $siteB = $this->makeLocation('SEC-WFB');
        $manager = $this->makeUser('Manager', $siteA);
        $definition = WorkflowDefinition::query()->create([
            'location_id' => $siteB->id,
            'module_key' => 'procurement',
            'name' => 'Workflow hors perimetre',
            'trigger_event' => 'request.submitted',
            'is_active' => true,
        ]);

        $this->actingAs($manager)
            ->postJson("/api/v1/workflow/definitions/{$definition->id}/steps", [
                'step_name' => 'Validation manager',
                'step_order' => 1,
                'sla_hours' => 24,
            ])
            ->assertForbidden();
    }

    public function test_message_acknowledgement_is_scoped_to_message_location(): void
    {
        $siteA = $this->makeLocation('SEC-CMA');
        $siteB = $this->makeLocation('SEC-CMB');
        $manager = $this->makeUser('Manager', $siteA);
        $sender = $this->makeUser('Manager', $siteB);
        $message = CommunicationMessage::query()->create([
            'sender_id' => $sender->id,
            'location_id' => $siteB->id,
            'subject' => 'Message hors perimetre',
            'body' => 'Contenu',
            'priority' => 'normal',
            'status' => 'sent',
            'sent_at' => now(),
        ]);
        $recipient = MessageRecipient::query()->create([
            'communication_message_id' => $message->id,
            'location_id' => $siteB->id,
            'status' => 'unread',
        ]);

        $this->actingAs($manager)
            ->postJson("/api/v1/communication/recipients/{$recipient->id}/acknowledge")
            ->assertForbidden();
    }

    public function test_message_acknowledgement_requires_current_user_recipient(): void
    {
        $site = $this->makeLocation('SEC-CUR');
        $manager = $this->makeUser('Manager', $site);
        $otherRecipient = $this->makeUser('Agent', $site);
        $message = CommunicationMessage::query()->create([
            'sender_id' => $manager->id,
            'location_id' => $site->id,
            'subject' => 'Message meme site',
            'body' => 'Contenu',
            'priority' => 'normal',
            'status' => 'sent',
            'sent_at' => now(),
        ]);
        $recipient = MessageRecipient::query()->create([
            'communication_message_id' => $message->id,
            'user_id' => $otherRecipient->id,
            'location_id' => $site->id,
            'status' => 'unread',
        ]);

        $this->actingAs($manager)
            ->postJson("/api/v1/communication/recipients/{$recipient->id}/acknowledge")
            ->assertForbidden();
    }

    public function test_mobile_push_requires_strict_record_payload(): void
    {
        $user = User::query()->where('email', 'superadmin@facom.org')->firstOrFail();

        $this->actingAs($user)
            ->postJson('/api/v1/mobile/push', [
                'module_key' => 'beneficiaries',
                'records' => [
                    ['payload' => ['name' => 'missing type']],
                ],
            ])
            ->assertUnprocessable();
    }

    public function test_mobile_sync_rejects_foreign_device_uuid(): void
    {
        $siteA = $this->makeLocation('SEC-MOA');
        $siteB = $this->makeLocation('SEC-MOB');
        $manager = $this->makeUser('Manager', $siteA);
        $foreignUser = $this->makeUser('Agent', $siteB);
        $device = MobileDevice::query()->create([
            'user_id' => $foreignUser->id,
            'location_id' => $siteB->id,
            'device_uuid' => 'foreign-device-'.uniqid(),
            'device_name' => 'Foreign device',
            'status' => 'active',
        ]);

        $this->actingAs($manager)
            ->postJson('/api/v1/mobile/pull', [
                'device_uuid' => $device->device_uuid,
                'module_key' => 'projects',
            ])
            ->assertForbidden();
    }

    public function test_mobile_sync_rejects_unknown_module_key(): void
    {
        $user = User::query()->where('email', 'superadmin@facom.org')->firstOrFail();

        $this->actingAs($user)
            ->postJson('/api/v1/mobile/pull', ['module_key' => 'finance'])
            ->assertUnprocessable();
    }

    public function test_alert_acknowledgement_is_scoped_to_alert_location(): void
    {
        $siteA = $this->makeLocation('SEC-ALA');
        $siteB = $this->makeLocation('SEC-ALB');
        $manager = $this->makeUser('Manager', $siteA);
        $alert = CriticalAlert::query()->create([
            'location_id' => $siteB->id,
            'module_key' => 'finance',
            'title' => 'Alerte hors perimetre',
            'severity' => 'critical',
            'status' => 'open',
        ]);

        $this->actingAs($manager)
            ->postJson("/api/v1/notifications/alerts/{$alert->id}/acknowledge")
            ->assertForbidden();
    }

    public function test_workflow_decision_is_scoped_to_request_location(): void
    {
        $siteA = $this->makeLocation('SEC-DCA');
        $siteB = $this->makeLocation('SEC-DCB');
        $manager = $this->makeUser('Manager', $siteA);
        $requester = $this->makeUser('Agent', $siteB);
        $approvalRequest = ApprovalRequest::query()->create([
            'requested_by' => $requester->id,
            'location_id' => $siteB->id,
            'module_key' => 'finance',
            'record_type' => 'expense',
            'record_id' => 1,
            'title' => 'Decision hors perimetre',
            'status' => 'pending',
            'submitted_at' => now(),
        ]);

        $this->actingAs($manager)
            ->postJson("/api/v1/workflow/requests/{$approvalRequest->id}/decide", [
                'decision' => 'approved',
            ])
            ->assertForbidden();
    }

    public function test_announcement_acknowledgement_is_scoped_to_announcement_location(): void
    {
        $siteA = $this->makeLocation('SEC-ANA');
        $siteB = $this->makeLocation('SEC-ANB');
        $manager = $this->makeUser('Manager', $siteA);
        $publisher = $this->makeUser('Manager', $siteB);
        $announcement = InternalAnnouncement::query()->create([
            'location_id' => $siteB->id,
            'published_by' => $publisher->id,
            'title' => 'Annonce hors perimetre',
            'content' => 'Contenu',
            'audience' => 'location',
            'priority' => 'normal',
            'status' => 'published',
            'published_at' => now(),
        ]);

        $this->actingAs($manager)
            ->postJson("/api/v1/communication/announcements/{$announcement->id}/acknowledge")
            ->assertForbidden();
    }

    public function test_security_headers_are_applied_to_api_responses(): void
    {
        $this->getJson('/api/public/portal')
            ->assertHeader('X-Content-Type-Options', 'nosniff')
            ->assertHeader('X-Frame-Options', 'DENY')
            ->assertHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    }

    public function test_managed_documents_are_stored_on_private_disk(): void
    {
        Storage::fake('local');
        $user = User::query()->where('email', 'superadmin@facom.org')->firstOrFail();

        $documentPath = $this->actingAs($user)
            ->post('/api/v1/documents', [
                'title' => 'Document prive test',
                'document_type' => 'policy',
                'confidentiality' => 'confidential',
                'validation_status' => 'pending',
                'file' => UploadedFile::fake()->create('policy.pdf', 16, 'application/pdf'),
            ])
            ->assertCreated()
            ->json('document.file_path');

        Storage::disk('local')->assertExists($documentPath);
    }

    public function test_finance_receipts_are_stored_on_private_disk(): void
    {
        Storage::fake('local');
        $user = User::query()->where('email', 'superadmin@facom.org')->firstOrFail();
        $project = Project::query()->create([
            'code' => 'PRJ-FIN-'.uniqid(),
            'location_id' => $user->location_id,
            'title' => 'Projet finance receipts',
            'currency' => 'USD',
            'progress' => 0,
            'status' => 'active',
            'workflow_status' => 'draft',
        ]);

        $receiptPath = $this->actingAs($user)
            ->post('/api/v1/finance/expenses', [
                'project_id' => $project->id,
                'expense_date' => now()->toDateString(),
                'description' => 'Recu prive test',
                'amount' => 125,
                'currency' => 'USD',
                'status' => 'draft',
                'workflow_status' => 'draft',
                'receipt' => UploadedFile::fake()->create('receipt.pdf', 12, 'application/pdf'),
            ])
            ->assertCreated()
            ->json('expense.receipt_path');

        Storage::disk('local')->assertExists($receiptPath);
    }

    public function test_governance_audit_fields_cannot_be_forged(): void
    {
        $user = User::query()->where('email', 'superadmin@facom.org')->firstOrFail();
        $forgedUser = $this->makeUser('Agent');

        $this->actingAs($user, 'web');

        $feedback = CommunityFeedback::query()->create([
            'location_id' => $user->location_id,
            'case_number' => 'FB-GOV-'.uniqid(),
            'feedback_type' => 'complaint',
            'priority' => 'medium',
            'status' => 'open',
            'summary' => 'Tentative de forge audit',
            'received_at' => now(),
            'created_by' => $forgedUser->id,
            'updated_by' => $forgedUser->id,
        ]);

        $this->assertSame($user->id, $feedback->created_by);
        $this->assertSame($user->id, $feedback->updated_by);
    }

    private function makeUser(string $role, ?Location $location = null): User
    {
        $location ??= Location::query()->firstOrFail();

        return User::query()->create([
            'name' => 'Security Test '.$role.' '.uniqid(),
            'email' => 'security-'.uniqid().'@example.org',
            'password' => 'StrongPassword!123',
            'role' => $role,
            'location_id' => $location->id,
            'is_active' => true,
        ]);
    }

    private function makeLocation(string $codePrefix): Location
    {
        $code = $codePrefix.'-'.strtoupper(substr(uniqid(), -6));

        return Location::query()->create([
            'code' => $code,
            'name' => 'Location '.$code,
            'country' => 'RDC',
            'city' => 'Kinshasa',
            'is_active' => true,
        ]);
    }
}
