<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Jobs\ProcessNotificationDelivery;
use App\Models\ApprovalDecision;
use App\Models\ApprovalRequest;
use App\Models\AuditLog;
use App\Models\Beneficiary;
use App\Models\CommunityFeedback;
use App\Models\CriticalAlert;
use App\Models\FeedbackAssignment;
use App\Models\FeedbackChannel;
use App\Models\FeedbackResolution;
use App\Models\NotificationDelivery;
use App\Models\NotificationRecipient;
use App\Models\NotificationRule;
use App\Models\WorkflowDefinition;
use App\Models\WorkflowStep;
use App\Support\AuthorizesMenuAccess;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class EngagementController extends Controller
{
    use AuthorizesMenuAccess;

    public function notificationsSummary(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'notifications', 'read');

        $rules = NotificationRule::query()->with('location', 'recipients')->visibleFor($request->user())->latest()->get();
        $alerts = CriticalAlert::query()->with('rule', 'location', 'assignee')->visibleFor($request->user())->latest()->limit(100)->get();
        $deliveries = NotificationDelivery::query()
            ->with('alert', 'rule', 'notificationRecipient')
            ->when(! $request->user()->isGlobalAdmin(), fn ($query) => $query->whereHas('alert', fn ($alert) => $alert->where('location_id', $request->user()->location_id)))
            ->latest()
            ->limit(100)
            ->get();

        return response()->json([
            'rules' => $rules,
            'alerts' => $alerts,
            'deliveries' => $deliveries,
            'summary' => [
                'active_rules' => $rules->where('is_active', true)->count(),
                'open_alerts' => $alerts->where('status', 'open')->count(),
                'critical_alerts' => $alerts->whereIn('severity', ['critical', 'emergency'])->count(),
                'failed_deliveries' => $deliveries->where('status', 'failed')->count(),
            ],
        ]);
    }

    public function storeNotificationRule(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'notifications', 'create');

        $data = $request->validate([
            'module_key' => ['required', 'string', 'max:80'],
            'rule_name' => ['required', 'string', 'max:180'],
            'trigger_event' => ['required', 'string', 'max:120'],
            'severity' => ['required', Rule::in(['info', 'warning', 'critical', 'emergency'])],
            'channels' => ['nullable', 'array'],
            'channels.*' => [Rule::in(['in_app', 'email', 'sms', 'whatsapp'])],
            'condition_notes' => ['nullable', 'string'],
            'location_id' => ['nullable', 'exists:locations,id'],
            'is_active' => ['boolean'],
        ]);

        $data['location_id'] = $request->user()->isGlobalAdmin() ? ($data['location_id'] ?? $request->user()->location_id) : $request->user()->location_id;
        $data['channels'] = $data['channels'] ?? ['in_app'];
        $data['is_active'] = $data['is_active'] ?? true;

        $rule = NotificationRule::query()->create($data);
        AuditLog::record($request, 'notification_rule.create', $rule);

        return response()->json(['rule' => $rule->load('location')], 201);
    }

    public function storeNotificationRecipient(Request $request, NotificationRule $rule): JsonResponse
    {
        $this->authorizeMenu($request, 'notifications', 'create');
        abort_unless(NotificationRule::query()->visibleFor($request->user())->whereKey($rule->id)->exists(), 403, 'Regle non autorisee.');

        $data = $request->validate([
            'user_id' => ['nullable', 'exists:users,id'],
            'recipient_type' => ['required', Rule::in(['user', 'role', 'external'])],
            'recipient_name' => ['nullable', 'string', 'max:180'],
            'email' => ['nullable', 'email', 'max:180'],
            'phone' => ['nullable', 'string', 'max:80'],
            'is_active' => ['boolean'],
        ]);

        $data['notification_rule_id'] = $rule->id;
        $data['location_id'] = $rule->location_id;
        $data['is_active'] = $data['is_active'] ?? true;

        $recipient = NotificationRecipient::query()->create($data);
        AuditLog::record($request, 'notification_recipient.create', $recipient);

        return response()->json(['recipient' => $recipient->load('user', 'location')], 201);
    }

    public function storeCriticalAlert(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'notifications', 'create');

        $data = $request->validate([
            'notification_rule_id' => ['nullable', 'exists:notification_rules,id'],
            'module_key' => ['required', 'string', 'max:80'],
            'title' => ['required', 'string', 'max:220'],
            'message' => ['nullable', 'string'],
            'severity' => ['required', Rule::in(['info', 'warning', 'critical', 'emergency'])],
            'assigned_to' => ['nullable', 'exists:users,id'],
            'location_id' => ['nullable', 'exists:locations,id'],
        ]);

        if (! blank($data['notification_rule_id'] ?? null)) {
            NotificationRule::query()->visibleFor($request->user())->findOrFail($data['notification_rule_id']);
        }

        $data['location_id'] = $request->user()->isGlobalAdmin() ? ($data['location_id'] ?? $request->user()->location_id) : $request->user()->location_id;
        $data['status'] = 'open';

        $alert = CriticalAlert::query()->create($data);
        $this->queueAlertDeliveries($alert);
        AuditLog::record($request, 'critical_alert.create', $alert);

        return response()->json(['alert' => $alert->load('rule', 'location', 'assignee', 'deliveries')], 201);
    }

    public function acknowledgeCriticalAlert(Request $request, CriticalAlert $alert): JsonResponse
    {
        $this->authorizeMenu($request, 'notifications', 'update');
        abort_unless(CriticalAlert::query()->visibleFor($request->user())->whereKey($alert->id)->exists(), 403, 'Alerte non autorisee.');

        $alert->update([
            'status' => 'acknowledged',
            'acknowledged_at' => now(),
            'assigned_to' => $alert->assigned_to ?? $request->user()->id,
        ]);
        AuditLog::record($request, 'critical_alert.acknowledge', $alert);

        return response()->json(['alert' => $alert->load('rule', 'location', 'assignee')]);
    }

    public function workflowSummary(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'workflow', 'read');

        $definitions = WorkflowDefinition::query()->with('location', 'steps')->visibleFor($request->user())->latest()->get();
        $requests = ApprovalRequest::query()
            ->with('workflow', 'currentStep', 'requester', 'location', 'decisions.decider')
            ->visibleFor($request->user())
            ->latest()
            ->limit(100)
            ->get();
        $decisions = ApprovalDecision::query()
            ->with('request', 'step', 'decider')
            ->whereHas('request', fn ($query) => $query->visibleFor($request->user()))
            ->latest()
            ->limit(100)
            ->get();

        return response()->json([
            'definitions' => $definitions,
            'requests' => $requests,
            'decisions' => $decisions,
            'summary' => [
                'active_workflows' => $definitions->where('is_active', true)->count(),
                'pending_requests' => $requests->where('status', 'pending')->count(),
                'approved_requests' => $requests->where('status', 'approved')->count(),
                'rejected_requests' => $requests->where('status', 'rejected')->count(),
            ],
        ]);
    }

    public function storeWorkflowDefinition(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'workflow', 'create');

        $data = $request->validate([
            'module_key' => ['required', 'string', 'max:80'],
            'name' => ['required', 'string', 'max:180'],
            'description' => ['nullable', 'string'],
            'trigger_event' => ['required', 'string', 'max:120'],
            'location_id' => ['nullable', 'exists:locations,id'],
            'is_active' => ['boolean'],
        ]);

        $data['location_id'] = $request->user()->isGlobalAdmin() ? ($data['location_id'] ?? $request->user()->location_id) : $request->user()->location_id;
        $data['is_active'] = $data['is_active'] ?? true;

        $definition = WorkflowDefinition::query()->create($data);
        AuditLog::record($request, 'workflow_definition.create', $definition);

        return response()->json(['definition' => $definition->load('location', 'steps')], 201);
    }

    public function storeWorkflowStep(Request $request, WorkflowDefinition $definition): JsonResponse
    {
        $this->authorizeMenu($request, 'workflow', 'create');
        abort_unless(WorkflowDefinition::query()->visibleFor($request->user())->whereKey($definition->id)->exists(), 403, 'Workflow non autorise.');

        $data = $request->validate([
            'step_name' => ['required', 'string', 'max:180'],
            'step_order' => ['required', 'integer', 'min:1'],
            'approver_role' => ['nullable', 'string', 'max:80'],
            'approver_user_id' => ['nullable', 'exists:users,id'],
            'is_required' => ['boolean'],
            'sla_hours' => ['required', 'integer', 'min:1', 'max:720'],
        ]);

        $data['workflow_definition_id'] = $definition->id;
        $data['is_required'] = $data['is_required'] ?? true;

        $step = WorkflowStep::query()->create($data);
        AuditLog::record($request, 'workflow_step.create', $step);

        return response()->json(['step' => $step->load('approver')], 201);
    }

    public function storeApprovalRequest(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'workflow', 'create');

        $data = $request->validate([
            'workflow_definition_id' => ['nullable', 'exists:workflow_definitions,id'],
            'module_key' => ['required', 'string', 'max:80'],
            'record_type' => ['required', 'string', 'max:120'],
            'record_id' => ['nullable', 'integer', 'min:1'],
            'title' => ['required', 'string', 'max:220'],
            'justification' => ['nullable', 'string'],
            'location_id' => ['nullable', 'exists:locations,id'],
        ]);

        $definition = ! blank($data['workflow_definition_id'] ?? null)
            ? WorkflowDefinition::query()->visibleFor($request->user())->with('steps')->findOrFail($data['workflow_definition_id'])
            : null;
        $firstStep = $definition?->steps?->first();

        $approvalRequest = ApprovalRequest::query()->create([
            ...$data,
            'current_step_id' => $firstStep?->id,
            'requested_by' => $request->user()->id,
            'location_id' => $request->user()->isGlobalAdmin() ? ($data['location_id'] ?? $request->user()->location_id) : $request->user()->location_id,
            'status' => 'pending',
            'submitted_at' => now(),
        ]);
        AuditLog::record($request, 'approval_request.create', $approvalRequest);

        return response()->json(['request' => $approvalRequest->load('workflow', 'currentStep', 'requester', 'location')], 201);
    }

    public function decideApprovalRequest(Request $request, ApprovalRequest $approvalRequest): JsonResponse
    {
        $this->authorizeMenu($request, 'workflow', 'approve');
        abort_unless(ApprovalRequest::query()->visibleFor($request->user())->whereKey($approvalRequest->id)->exists(), 403, 'Demande non autorisee.');

        $data = $request->validate([
            'decision' => ['required', Rule::in(['approved', 'rejected', 'returned'])],
            'comments' => ['nullable', 'string'],
        ]);

        $decision = ApprovalDecision::query()->create([
            'approval_request_id' => $approvalRequest->id,
            'workflow_step_id' => $approvalRequest->current_step_id,
            'decided_by' => $request->user()->id,
            'decision' => $data['decision'],
            'comments' => $data['comments'] ?? null,
            'decided_at' => now(),
        ]);

        $nextStep = null;
        if ($data['decision'] === 'approved' && $approvalRequest->workflow) {
            $nextStep = $approvalRequest->workflow->steps()
                ->where('step_order', '>', $approvalRequest->currentStep?->step_order ?? 0)
                ->orderBy('step_order')
                ->first();
        }

        $approvalRequest->update([
            'current_step_id' => $data['decision'] === 'approved' ? $nextStep?->id : $approvalRequest->current_step_id,
            'status' => $data['decision'] === 'approved' && $nextStep ? 'pending' : $data['decision'],
            'completed_at' => $data['decision'] === 'approved' && $nextStep ? null : now(),
        ]);
        AuditLog::record($request, 'approval_request.decision', $approvalRequest, ['decision' => $data['decision']]);

        return response()->json([
            'decision' => $decision->load('step', 'decider'),
            'request' => $approvalRequest->fresh()->load('workflow', 'currentStep', 'decisions.decider'),
        ]);
    }

    public function feedbackSummary(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'feedback', 'read');

        $channels = FeedbackChannel::query()->with('location')->visibleFor($request->user())->latest()->get();
        $feedback = CommunityFeedback::query()
            ->with('channel', 'location', 'beneficiary', 'assignments.assignee', 'resolutions.resolver')
            ->visibleFor($request->user())
            ->latest()
            ->limit(100)
            ->get();
        $assignments = FeedbackAssignment::query()
            ->with('feedback', 'assignee', 'assigner')
            ->whereHas('feedback', fn ($query) => $query->visibleFor($request->user()))
            ->latest()
            ->limit(100)
            ->get();
        $resolutions = FeedbackResolution::query()
            ->with('feedback', 'resolver')
            ->whereHas('feedback', fn ($query) => $query->visibleFor($request->user()))
            ->latest()
            ->limit(100)
            ->get();

        return response()->json([
            'channels' => $channels,
            'feedback' => $feedback,
            'assignments' => $assignments,
            'resolutions' => $resolutions,
            'summary' => [
                'active_channels' => $channels->where('is_active', true)->count(),
                'open_cases' => $feedback->whereIn('status', ['open', 'assigned', 'in_review'])->count(),
                'sensitive_cases' => $feedback->where('is_sensitive', true)->count(),
                'resolved_cases' => $feedback->where('status', 'resolved')->count(),
            ],
        ]);
    }

    public function storeFeedbackChannel(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'feedback', 'create');

        $data = $request->validate([
            'name' => ['required', 'string', 'max:180'],
            'channel_type' => ['required', Rule::in(['hotline', 'email', 'suggestion_box', 'community_meeting', 'field_agent', 'web'])],
            'contact_value' => ['nullable', 'string', 'max:180'],
            'description' => ['nullable', 'string'],
            'location_id' => ['nullable', 'exists:locations,id'],
            'is_active' => ['boolean'],
        ]);

        $data['location_id'] = $request->user()->isGlobalAdmin() ? ($data['location_id'] ?? $request->user()->location_id) : $request->user()->location_id;
        $data['is_active'] = $data['is_active'] ?? true;

        $channel = FeedbackChannel::query()->create($data);
        AuditLog::record($request, 'feedback_channel.create', $channel);

        return response()->json(['channel' => $channel->load('location')], 201);
    }

    public function storeCommunityFeedback(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'feedback', 'create');

        $data = $request->validate([
            'feedback_channel_id' => ['nullable', 'exists:feedback_channels,id'],
            'location_id' => ['nullable', 'exists:locations,id'],
            'beneficiary_id' => ['nullable', 'exists:beneficiaries,id'],
            'feedback_type' => ['required', Rule::in(['complaint', 'suggestion', 'question', 'compliment', 'incident'])],
            'category' => ['nullable', 'string', 'max:120'],
            'priority' => ['required', Rule::in(['low', 'medium', 'high', 'critical'])],
            'complainant_name' => ['nullable', 'string', 'max:180'],
            'complainant_contact' => ['nullable', 'string', 'max:180'],
            'is_anonymous' => ['boolean'],
            'is_sensitive' => ['boolean'],
            'summary' => ['required', 'string'],
            'details' => ['nullable', 'string'],
        ]);

        if (! blank($data['feedback_channel_id'] ?? null)) {
            FeedbackChannel::query()->visibleFor($request->user())->findOrFail($data['feedback_channel_id']);
        }

        if (! blank($data['beneficiary_id'] ?? null)) {
            Beneficiary::query()->visibleFor($request->user())->findOrFail($data['beneficiary_id']);
        }

        $feedback = CommunityFeedback::query()->create([
            ...$data,
            'location_id' => $request->user()->isGlobalAdmin() ? ($data['location_id'] ?? $request->user()->location_id) : $request->user()->location_id,
            'case_number' => 'FB-'.now()->format('YmdHis').'-'.Str::upper(Str::random(4)),
            'status' => 'open',
            'received_at' => now(),
        ]);
        AuditLog::record($request, 'community_feedback.create', $feedback);

        return response()->json(['feedback' => $feedback->load('channel', 'location', 'beneficiary')], 201);
    }

    public function assignCommunityFeedback(Request $request, CommunityFeedback $feedback): JsonResponse
    {
        $this->authorizeMenu($request, 'feedback', 'update');
        abort_unless(CommunityFeedback::query()->visibleFor($request->user())->whereKey($feedback->id)->exists(), 403, 'Feedback non autorise.');

        $data = $request->validate([
            'assigned_to' => ['required', 'exists:users,id'],
            'notes' => ['nullable', 'string'],
            'due_at' => ['nullable', 'date'],
        ]);

        $assignment = FeedbackAssignment::query()->create([
            'community_feedback_id' => $feedback->id,
            'assigned_to' => $data['assigned_to'],
            'assigned_by' => $request->user()->id,
            'notes' => $data['notes'] ?? null,
            'status' => 'assigned',
            'assigned_at' => now(),
            'due_at' => $data['due_at'] ?? null,
        ]);
        $feedback->update(['status' => 'assigned']);
        AuditLog::record($request, 'community_feedback.assign', $feedback, ['assigned_to' => $data['assigned_to']]);

        return response()->json(['assignment' => $assignment->load('feedback', 'assignee', 'assigner')], 201);
    }

    public function resolveCommunityFeedback(Request $request, CommunityFeedback $feedback): JsonResponse
    {
        $this->authorizeMenu($request, 'feedback', 'update');
        abort_unless(CommunityFeedback::query()->visibleFor($request->user())->whereKey($feedback->id)->exists(), 403, 'Feedback non autorise.');

        $data = $request->validate([
            'resolution_type' => ['required', Rule::in(['resolved', 'referred', 'unsubstantiated', 'closed'])],
            'resolution_summary' => ['required', 'string'],
            'corrective_actions' => ['nullable', 'string'],
            'complainant_notified' => ['boolean'],
        ]);

        $resolution = FeedbackResolution::query()->create([
            ...$data,
            'community_feedback_id' => $feedback->id,
            'resolved_by' => $request->user()->id,
            'resolved_at' => now(),
        ]);
        $feedback->update([
            'status' => $data['resolution_type'] === 'resolved' ? 'resolved' : 'closed',
            'closed_at' => now(),
        ]);
        AuditLog::record($request, 'community_feedback.resolve', $feedback, ['resolution_type' => $data['resolution_type']]);

        return response()->json(['resolution' => $resolution->load('feedback', 'resolver')], 201);
    }

    private function queueAlertDeliveries(CriticalAlert $alert): void
    {
        $rule = $alert->rule()->with('recipients')->first();
        $channels = $rule?->channels ?: ['in_app'];
        $recipients = $rule?->recipients?->where('is_active', true) ?? collect();

        if ($recipients->isEmpty()) {
            $delivery = NotificationDelivery::query()->create([
                'critical_alert_id' => $alert->id,
                'notification_rule_id' => $rule?->id,
                'channel' => 'in_app',
                'recipient' => 'Administrateurs FACOM',
                'status' => 'queued',
            ]);
            ProcessNotificationDelivery::dispatch($delivery->id);

            return;
        }

        foreach ($recipients as $recipient) {
            foreach ($channels as $channel) {
                $delivery = NotificationDelivery::query()->create([
                    'critical_alert_id' => $alert->id,
                    'notification_rule_id' => $rule?->id,
                    'notification_recipient_id' => $recipient->id,
                    'channel' => $channel,
                    'recipient' => $recipient->email ?: $recipient->phone ?: $recipient->recipient_name,
                    'status' => 'queued',
                ]);
                ProcessNotificationDelivery::dispatch($delivery->id);
            }
        }
    }
}
