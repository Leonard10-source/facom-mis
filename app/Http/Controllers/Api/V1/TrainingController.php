<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\TrainingAttendance;
use App\Models\TrainingCertificate;
use App\Models\TrainingParticipant;
use App\Models\TrainingSession;
use App\Support\AuthorizesMenuAccess;
use App\Support\AssertsVisibleRelations;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class TrainingController extends Controller
{
    use AuthorizesMenuAccess;
    use AssertsVisibleRelations;

    public function summary(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'training', 'read');

        $sessions = TrainingSession::query()->with('project', 'location', 'participants.attendances', 'participants.certificates')->visibleFor($request->user())->latest()->get();
        $participants = TrainingParticipant::query()->with('session.location', 'attendances', 'certificates')->whereHas('session', fn ($query) => $query->visibleFor($request->user()))->latest()->get();
        $certificates = TrainingCertificate::query()->with('participant.session.location')->whereHas('participant.session', fn ($query) => $query->visibleFor($request->user()))->latest()->get();

        return response()->json([
            'sessions' => $sessions,
            'participants' => $participants,
            'certificates' => $certificates,
            'summary' => [
                'sessions_total' => $sessions->count(),
                'completed_sessions' => $sessions->where('status', 'completed')->count(),
                'participants_total' => $participants->count(),
                'certificates_issued' => $certificates->where('status', 'issued')->count(),
            ],
        ]);
    }

    public function storeSession(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'training', 'create');

        $data = $this->trainingSessionData($request);

        $data['code'] = 'TRN-'.now()->format('Ymd').'-'.Str::upper(Str::random(4));
        $data['location_id'] = $request->user()->isGlobalAdmin() ? ($data['location_id'] ?? $request->user()->location_id) : $request->user()->location_id;
        $data['target_participants'] = $data['target_participants'] ?? 0;
        $session = TrainingSession::query()->create($data);
        AuditLog::record($request, 'training_session.create', $session);

        return response()->json(['session' => $session->load('project', 'location')], 201);
    }

    public function updateSession(Request $request, TrainingSession $session): JsonResponse
    {
        $this->authorizeMenu($request, 'training', 'update');
        abort_unless(TrainingSession::query()->visibleFor($request->user())->whereKey($session->id)->exists(), 403, 'Session non autorisee.');

        $data = $this->trainingSessionData($request, $session);
        $data['location_id'] = $request->user()->isGlobalAdmin() ? ($data['location_id'] ?? $request->user()->location_id) : $request->user()->location_id;
        $data['target_participants'] = $data['target_participants'] ?? 0;

        $session->update($data);
        AuditLog::record($request, 'training_session.update', $session);

        return response()->json(['session' => $session->refresh()->load('project', 'location', 'participants.attendances', 'participants.certificates')]);
    }

    public function destroySession(Request $request, TrainingSession $session): JsonResponse
    {
        $this->authorizeMenu($request, 'training', 'delete');
        abort_unless(TrainingSession::query()->visibleFor($request->user())->whereKey($session->id)->exists(), 403, 'Session non autorisee.');

        $session->loadCount('participants');

        if ($session->participants_count > 0) {
            $session->update(['status' => 'cancelled', 'workflow_status' => 'archived']);
            AuditLog::record($request, 'training_session.archive', $session);

            return response()->json([
                'action' => 'archived',
                'message' => 'Session archivee afin de conserver les participants, presences et attestations.',
                'session' => $session->refresh()->load('project', 'location'),
            ]);
        }

        AuditLog::record($request, 'training_session.delete', $session);
        $session->delete();

        return response()->json(['action' => 'deleted', 'message' => 'Session supprimee avec succes.']);
    }

    public function storeParticipant(Request $request, TrainingSession $session): JsonResponse
    {
        $this->authorizeMenu($request, 'training', 'create');
        abort_unless(TrainingSession::query()->visibleFor($request->user())->whereKey($session->id)->exists(), 403, 'Session non autorisee.');

        $data = $this->trainingParticipantData($request);

        $participant = $session->participants()->create($data);
        AuditLog::record($request, 'training_participant.create', $participant);

        return response()->json(['participant' => $participant->load('session')], 201);
    }

    public function updateParticipant(Request $request, TrainingParticipant $participant): JsonResponse
    {
        $this->authorizeMenu($request, 'training', 'update');
        abort_unless($participant->session()->visibleFor($request->user())->exists(), 403, 'Participant non autorise.');

        $participant->update($this->trainingParticipantData($request));
        AuditLog::record($request, 'training_participant.update', $participant);

        return response()->json(['participant' => $participant->refresh()->load('session.location', 'attendances', 'certificates')]);
    }

    public function destroyParticipant(Request $request, TrainingParticipant $participant): JsonResponse
    {
        $this->authorizeMenu($request, 'training', 'delete');
        abort_unless($participant->session()->visibleFor($request->user())->exists(), 403, 'Participant non autorise.');

        $participant->loadCount(['attendances', 'certificates']);

        if ($participant->attendances_count + $participant->certificates_count > 0) {
            $participant->update(['status' => 'dropped']);
            AuditLog::record($request, 'training_participant.archive', $participant);

            return response()->json([
                'action' => 'archived',
                'message' => 'Participant archive afin de conserver son historique de presence ou attestation.',
                'participant' => $participant->refresh()->load('session'),
            ]);
        }

        AuditLog::record($request, 'training_participant.delete', $participant);
        $participant->delete();

        return response()->json(['action' => 'deleted', 'message' => 'Participant supprime avec succes.']);
    }

    public function storeAttendance(Request $request, TrainingParticipant $participant): JsonResponse
    {
        $this->authorizeMenu($request, 'training', 'update');
        abort_unless($participant->session()->visibleFor($request->user())->exists(), 403, 'Participant non autorise.');

        $data = $request->validate([
            'attendance_date' => ['required', 'date'],
            'status' => ['required', Rule::in(['present', 'absent', 'late', 'excused'])],
            'notes' => ['nullable', 'string'],
        ]);

        $attendance = TrainingAttendance::query()->updateOrCreate(
            ['training_participant_id' => $participant->id, 'attendance_date' => $data['attendance_date']],
            [...$data, 'training_participant_id' => $participant->id],
        );
        AuditLog::record($request, 'training_attendance.upsert', $attendance);

        return response()->json(['attendance' => $attendance], 201);
    }

    public function issueCertificate(Request $request, TrainingParticipant $participant): JsonResponse
    {
        $this->authorizeMenu($request, 'training', 'approve');
        abort_unless($participant->session()->visibleFor($request->user())->exists(), 403, 'Participant non autorise.');
        $participant->load('session', 'attendances', 'certificates');
        abort_unless($participant->session?->status === 'completed', 422, 'La session doit etre terminee avant emission des attestations.');
        abort_if($participant->certificates()->where('status', 'issued')->exists(), 422, 'Une attestation a deja ete emise pour ce participant.');
        abort_unless($participant->attendances()->whereIn('status', ['present', 'late'])->exists(), 422, 'Une presence effective est requise avant emission de l attestation.');

        $certificate = TrainingCertificate::query()->create([
            'training_participant_id' => $participant->id,
            'certificate_number' => 'CERT-'.now()->format('Ymd').'-'.Str::upper(Str::random(5)),
            'issued_at' => now(),
            'status' => 'issued',
        ]);
        $participant->update(['status' => 'certified']);
        AuditLog::record($request, 'training_certificate.issue', $certificate);

        return response()->json(['certificate' => $certificate->load('participant.session')], 201);
    }

    private function trainingSessionData(Request $request, ?TrainingSession $session = null): array
    {
        $data = $request->validate([
            'project_id' => ['nullable', 'exists:projects,id'],
            'location_id' => ['nullable', 'exists:locations,id'],
            'title' => ['required', 'string', 'max:220'],
            'topic' => ['nullable', 'string', 'max:160'],
            'facilitator' => ['nullable', 'string', 'max:180'],
            'starts_at' => ['nullable', 'date'],
            'ends_at' => ['nullable', 'date', 'after_or_equal:starts_at'],
            'venue' => ['nullable', 'string', 'max:180'],
            'target_participants' => ['nullable', 'integer', 'min:0'],
            'status' => ['required', Rule::in(['planned', 'ongoing', 'completed', 'cancelled'])],
            'workflow_status' => ['nullable', Rule::in(['draft', 'submitted'])],
        ]);

        $this->assertVisibleProject($request->user(), isset($data['project_id']) ? (int) $data['project_id'] : null);

        return $this->constrainWorkflowStatus($data, $session?->workflow_status);
    }

    private function trainingParticipantData(Request $request): array
    {
        return $request->validate([
            'participant_type' => ['required', Rule::in(['beneficiary', 'employee', 'partner', 'external'])],
            'full_name' => ['required', 'string', 'max:180'],
            'gender' => ['nullable', 'string', 'max:30'],
            'phone' => ['nullable', 'string', 'max:80'],
            'organization' => ['nullable', 'string', 'max:180'],
            'role' => ['nullable', 'string', 'max:120'],
            'status' => ['required', Rule::in(['registered', 'attended', 'dropped', 'certified'])],
        ]);
    }
}
