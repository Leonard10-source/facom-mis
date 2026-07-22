<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AnnouncementRead;
use App\Models\AuditLog;
use App\Models\CommunicationGroup;
use App\Models\CommunicationMessage;
use App\Models\InternalAnnouncement;
use App\Models\MessageRecipient;
use App\Models\User;
use App\Support\AuthorizesMenuAccess;
use App\Support\PaginatesLists;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class CommunicationController extends Controller
{
    use AuthorizesMenuAccess;
    use PaginatesLists;

    public function summary(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'communication', 'read');

        $groupQuery = CommunicationGroup::query()->visibleFor($request->user());
        $messageQuery = CommunicationMessage::query()->visibleFor($request->user());
        $announcementQuery = InternalAnnouncement::query()->visibleFor($request->user());
        $recipientQuery = MessageRecipient::query()
            ->whereHas('message', fn ($query) => $query->visibleFor($request->user()));

        $groupsTotal = (clone $groupQuery)->count();
        $activeGroups = (clone $groupQuery)->where('is_active', true)->count();
        $messagesTotal = (clone $messageQuery)->count();
        $urgentMessages = (clone $messageQuery)->where('priority', 'urgent')->count();
        $unreadRecipients = (clone $recipientQuery)->where('status', 'unread')->count();
        $acknowledgedRecipients = (clone $recipientQuery)->where('status', 'acknowledged')->count();
        $recipientsTotal = (clone $recipientQuery)->count();
        $publishedAnnouncements = (clone $announcementQuery)->where('status', 'published')->count();
        $draftAnnouncements = (clone $announcementQuery)->where('status', 'draft')->count();

        $myUnread = (clone $recipientQuery)
            ->where('user_id', $request->user()->id)
            ->where('status', 'unread')
            ->count();

        $byPriority = (clone $messageQuery)
            ->selectRaw('priority, count(*) as total')
            ->groupBy('priority')
            ->orderBy('priority')
            ->get()
            ->map(fn ($row) => ['priority' => $row->priority, 'total' => (int) $row->total]);

        $byAudience = (clone $announcementQuery)
            ->selectRaw('audience, count(*) as total')
            ->groupBy('audience')
            ->orderBy('audience')
            ->get()
            ->map(fn ($row) => ['audience' => $row->audience, 'total' => (int) $row->total]);

        $urgentList = (clone $messageQuery)
            ->with('group', 'sender', 'location')
            ->where('priority', 'urgent')
            ->latest()
            ->limit(8)
            ->get();

        $unreadList = (clone $recipientQuery)
            ->with(['message.sender', 'user', 'location'])
            ->where('status', 'unread')
            ->latest()
            ->limit(12)
            ->get();

        $groups = (clone $groupQuery)
            ->with('location')
            ->withCount('messages')
            ->orderBy('name')
            ->get();

        $users = User::query()
            ->when(
                ! $request->user()->isGlobalAdmin(),
                fn ($query) => $query->where('location_id', $request->user()->location_id),
            )
            ->orderBy('name')
            ->get(['id', 'name', 'email', 'role', 'location_id']);

        return response()->json([
            'summary' => [
                'active_groups' => $activeGroups,
                'groups_total' => $groupsTotal,
                'messages_sent' => $messagesTotal,
                'unread_messages' => $unreadRecipients,
                'my_unread' => $myUnread,
                'published_announcements' => $publishedAnnouncements,
                'draft_announcements' => $draftAnnouncements,
                'urgent_messages' => $urgentMessages,
                'acknowledgement_rate' => $recipientsTotal > 0
                    ? round(($acknowledgedRecipients / $recipientsTotal) * 100, 1)
                    : 0,
            ],
            'statistics' => [
                'messages_by_priority' => $byPriority,
                'announcements_by_audience' => $byAudience,
                'urgent_messages' => $urgentList,
                'unread_recipients' => $unreadList,
            ],
            'groups' => $groups,
            'users' => $users,
        ]);
    }

    public function indexMessages(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'communication', 'read');

        $query = CommunicationMessage::query()
            ->with('group', 'sender', 'location')
            ->withCount('recipients')
            ->visibleFor($request->user());

        $this->applyListFilters(
            $query,
            $request,
            ['subject', 'body', 'priority', 'status'],
            ['created_at', 'sent_at', 'priority', 'subject'],
            'sent_at',
        );

        if (! blank($request->query('priority'))) {
            $query->where('priority', $request->query('priority'));
        }

        if (! blank($request->query('communication_group_id'))) {
            $query->where('communication_group_id', $request->query('communication_group_id'));
        }

        $messages = $query->paginate($this->listLimit($request));

        return response()->json([
            'messages' => $messages->items(),
            'pagination' => $this->paginationMeta($messages),
            'meta' => $this->paginationMeta($messages),
        ]);
    }

    public function showMessage(Request $request, CommunicationMessage $message): JsonResponse
    {
        $this->authorizeMessage($request, $message, 'read');
        AuditLog::record($request, 'communication_message.view', $message);

        return response()->json([
            'message' => $message->load(['group', 'sender', 'location', 'recipients.user'])->loadCount('recipients'),
        ]);
    }

    public function storeMessage(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'communication', 'create');

        $data = $request->validate([
            'communication_group_id' => ['nullable', 'exists:communication_groups,id'],
            'subject' => ['required', 'string', 'max:220'],
            'body' => ['required', 'string'],
            'priority' => ['required', Rule::in(['low', 'normal', 'high', 'urgent'])],
            'recipient_role' => ['nullable', 'string', 'max:80'],
            'recipient_user_id' => ['nullable', 'exists:users,id'],
            'location_id' => ['nullable', 'exists:locations,id'],
        ]);

        if (! blank($data['communication_group_id'] ?? null)) {
            CommunicationGroup::query()->visibleFor($request->user())->findOrFail($data['communication_group_id']);
        }

        $message = CommunicationMessage::query()->create([
            'communication_group_id' => $data['communication_group_id'] ?? null,
            'sender_id' => $request->user()->id,
            'location_id' => $request->user()->isGlobalAdmin()
                ? ($data['location_id'] ?? $request->user()->location_id)
                : $request->user()->location_id,
            'subject' => $data['subject'],
            'body' => $data['body'],
            'priority' => $data['priority'],
            'status' => 'sent',
            'sent_at' => now(),
        ]);

        MessageRecipient::query()->create([
            'communication_message_id' => $message->id,
            'user_id' => $data['recipient_user_id'] ?? $request->user()->id,
            'recipient_role' => $data['recipient_role'] ?? null,
            'location_id' => $message->location_id,
            'status' => 'unread',
        ]);

        AuditLog::record($request, 'communication_message.create', $message);

        return response()->json([
            'message' => $message->load('group', 'sender', 'location', 'recipients.user'),
        ], 201);
    }

    public function destroyMessage(Request $request, CommunicationMessage $message): JsonResponse
    {
        $this->authorizeMessage($request, $message, 'delete');
        AuditLog::record($request, 'communication_message.delete', $message);
        $message->delete();

        return response()->json(['message' => 'Message supprime.']);
    }

    public function indexGroups(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'communication', 'read');

        $query = CommunicationGroup::query()
            ->with('location')
            ->withCount('messages')
            ->visibleFor($request->user());

        $this->applyListFilters(
            $query,
            $request,
            ['name', 'group_type', 'description'],
            ['created_at', 'name', 'group_type'],
            'created_at',
        );

        if ($request->boolean('active_only')) {
            $query->where('is_active', true);
        }

        $groups = $query->paginate($this->listLimit($request));

        return response()->json([
            'groups' => $groups->items(),
            'pagination' => $this->paginationMeta($groups),
            'meta' => $this->paginationMeta($groups),
        ]);
    }

    public function storeGroup(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'communication', 'create');

        $data = $this->groupData($request);
        $data['location_id'] = $request->user()->isGlobalAdmin()
            ? ($data['location_id'] ?? $request->user()->location_id)
            : $request->user()->location_id;
        $data['is_active'] = $data['is_active'] ?? true;

        $group = CommunicationGroup::query()->create($data);
        AuditLog::record($request, 'communication_group.create', $group);

        return response()->json(['group' => $group->load('location')], 201);
    }

    public function updateGroup(Request $request, CommunicationGroup $group): JsonResponse
    {
        $this->authorizeMenu($request, 'communication', 'update');
        abort_unless(
            CommunicationGroup::query()->visibleFor($request->user())->whereKey($group->id)->exists(),
            403,
            'Groupe non autorise.',
        );

        $data = $this->groupData($request);
        $data['location_id'] = $request->user()->isGlobalAdmin()
            ? ($data['location_id'] ?? $group->location_id)
            : $group->location_id;

        $group->update($data);
        AuditLog::record($request, 'communication_group.update', $group);

        return response()->json(['group' => $group->refresh()->load('location')->loadCount('messages')]);
    }

    public function destroyGroup(Request $request, CommunicationGroup $group): JsonResponse
    {
        $this->authorizeMenu($request, 'communication', 'delete');
        abort_unless(
            CommunicationGroup::query()->visibleFor($request->user())->whereKey($group->id)->exists(),
            403,
            'Groupe non autorise.',
        );
        abort_if($group->messages()->exists(), 422, 'Impossible de supprimer un groupe avec des messages.');

        AuditLog::record($request, 'communication_group.delete', $group);
        $group->delete();

        return response()->json(['message' => 'Groupe supprime.']);
    }

    public function indexAnnouncements(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'communication', 'read');

        $query = InternalAnnouncement::query()
            ->with('location', 'publisher')
            ->withCount('reads')
            ->visibleFor($request->user());

        $this->applyListFilters(
            $query,
            $request,
            ['title', 'content', 'audience', 'priority', 'status'],
            ['created_at', 'published_at', 'priority', 'title'],
            'created_at',
        );

        if (! blank($request->query('status'))) {
            $query->where('status', $request->query('status'));
        }

        if (! blank($request->query('audience'))) {
            $query->where('audience', $request->query('audience'));
        }

        $announcements = $query->paginate($this->listLimit($request));

        return response()->json([
            'announcements' => $announcements->items(),
            'pagination' => $this->paginationMeta($announcements),
            'meta' => $this->paginationMeta($announcements),
        ]);
    }

    public function showAnnouncement(Request $request, InternalAnnouncement $announcement): JsonResponse
    {
        $this->authorizeMenu($request, 'communication', 'read');
        abort_unless(
            InternalAnnouncement::query()->visibleFor($request->user())->whereKey($announcement->id)->exists(),
            403,
            'Annonce non autorisee.',
        );

        return response()->json([
            'announcement' => $announcement->load(['location', 'publisher', 'reads.user'])->loadCount('reads'),
        ]);
    }

    public function storeAnnouncement(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'communication', 'create');

        $data = $this->announcementData($request);
        $data['published_by'] = $request->user()->id;
        $data['location_id'] = $request->user()->isGlobalAdmin()
            ? ($data['location_id'] ?? $request->user()->location_id)
            : $request->user()->location_id;
        $data['published_at'] = ($data['status'] ?? null) === 'published' ? now() : null;

        $announcement = InternalAnnouncement::query()->create($data);
        AuditLog::record($request, 'internal_announcement.create', $announcement);

        return response()->json(['announcement' => $announcement->load('location', 'publisher')], 201);
    }

    public function updateAnnouncement(Request $request, InternalAnnouncement $announcement): JsonResponse
    {
        $this->authorizeMenu($request, 'communication', 'update');
        abort_unless(
            InternalAnnouncement::query()->visibleFor($request->user())->whereKey($announcement->id)->exists(),
            403,
            'Annonce non autorisee.',
        );

        $data = $this->announcementData($request);
        $data['location_id'] = $request->user()->isGlobalAdmin()
            ? ($data['location_id'] ?? $announcement->location_id)
            : $announcement->location_id;

        if (($data['status'] ?? null) === 'published' && ! $announcement->published_at) {
            $data['published_at'] = now();
        }

        $announcement->update($data);
        AuditLog::record($request, 'internal_announcement.update', $announcement);

        return response()->json([
            'announcement' => $announcement->refresh()->load(['location', 'publisher', 'reads.user'])->loadCount('reads'),
        ]);
    }

    public function destroyAnnouncement(Request $request, InternalAnnouncement $announcement): JsonResponse
    {
        $this->authorizeMenu($request, 'communication', 'delete');
        abort_unless(
            InternalAnnouncement::query()->visibleFor($request->user())->whereKey($announcement->id)->exists(),
            403,
            'Annonce non autorisee.',
        );

        AuditLog::record($request, 'internal_announcement.delete', $announcement);
        $announcement->delete();

        return response()->json(['message' => 'Annonce supprimee.']);
    }

    public function indexRecipients(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'communication', 'read');

        $query = MessageRecipient::query()
            ->with(['message.sender', 'message.group', 'user', 'location'])
            ->whereHas('message', fn ($builder) => $builder->visibleFor($request->user()));

        $this->applyListFilters(
            $query,
            $request,
            ['status', 'recipient_role'],
            ['created_at', 'status', 'acknowledged_at'],
            'created_at',
        );

        if (! blank($request->query('status'))) {
            $query->where('status', $request->query('status'));
        }

        if ($request->boolean('mine_only')) {
            $query->where('user_id', $request->user()->id);
        }

        $recipients = $query->paginate($this->listLimit($request));

        return response()->json([
            'recipients' => $recipients->items(),
            'pagination' => $this->paginationMeta($recipients),
            'meta' => $this->paginationMeta($recipients),
        ]);
    }

    public function acknowledgeMessage(Request $request, MessageRecipient $recipient): JsonResponse
    {
        $this->authorizeMenu($request, 'communication', 'update');
        abort_unless(
            MessageRecipient::query()
                ->whereKey($recipient->id)
                ->where('user_id', $request->user()->id)
                ->whereHas('message', fn ($query) => $query->visibleFor($request->user()))
                ->exists(),
            403,
            'Message non autorise.',
        );

        $recipient->update([
            'status' => 'acknowledged',
            'read_at' => $recipient->read_at ?? now(),
            'acknowledged_at' => now(),
        ]);
        AuditLog::record($request, 'message_recipient.acknowledge', $recipient);

        return response()->json(['recipient' => $recipient->load('message', 'user')]);
    }

    public function acknowledgeAnnouncement(Request $request, InternalAnnouncement $announcement): JsonResponse
    {
        $this->authorizeMenu($request, 'communication', 'update');
        abort_unless(
            InternalAnnouncement::query()->visibleFor($request->user())->whereKey($announcement->id)->exists(),
            403,
            'Annonce non autorisee.',
        );

        $read = AnnouncementRead::query()->updateOrCreate(
            ['internal_announcement_id' => $announcement->id, 'user_id' => $request->user()->id],
            [
                'read_at' => now(),
                'acknowledged_at' => now(),
                'status' => 'acknowledged',
            ],
        );
        AuditLog::record($request, 'announcement.acknowledge', $announcement);

        return response()->json(['read' => $read->load('announcement', 'user')]);
    }

    private function groupData(Request $request): array
    {
        return $request->validate([
            'name' => ['required', 'string', 'max:180'],
            'group_type' => ['required', Rule::in(['team', 'location', 'management', 'project', 'thematic', 'crisis'])],
            'description' => ['nullable', 'string'],
            'location_id' => ['nullable', 'exists:locations,id'],
            'is_active' => ['nullable', 'boolean'],
        ]);
    }

    private function announcementData(Request $request): array
    {
        return $request->validate([
            'title' => ['required', 'string', 'max:220'],
            'content' => ['required', 'string'],
            'audience' => ['required', Rule::in(['all', 'management', 'field', 'project', 'location'])],
            'priority' => ['required', Rule::in(['low', 'normal', 'high', 'urgent'])],
            'status' => ['required', Rule::in(['draft', 'published', 'archived'])],
            'location_id' => ['nullable', 'exists:locations,id'],
        ]);
    }

    private function authorizeMessage(Request $request, CommunicationMessage $message, string $ability): void
    {
        $this->authorizeMenu($request, 'communication', $ability);
        abort_unless(
            CommunicationMessage::query()->visibleFor($request->user())->whereKey($message->id)->exists(),
            403,
            'Message non autorise.',
        );
    }
}
