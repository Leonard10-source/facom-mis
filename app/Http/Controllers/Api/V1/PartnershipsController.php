<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\Donor;
use App\Models\Partner;
use App\Models\PartnerContact;
use App\Models\PartnershipAgreement;
use App\Models\Project;
use App\Support\AuthorizesMenuAccess;
use App\Support\PaginatesLists;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class PartnershipsController extends Controller
{
    use AuthorizesMenuAccess;
    use PaginatesLists;

    public function summary(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'partnerships', 'read');

        $partnerQuery = Partner::query()->visibleFor($request->user());
        $agreementQuery = PartnershipAgreement::query()
            ->whereHas('partner', fn ($query) => $query->visibleFor($request->user()));
        $contactQuery = PartnerContact::query()
            ->whereHas('partner', fn ($query) => $query->visibleFor($request->user()));

        $partnersTotal = (clone $partnerQuery)->count();
        $agreements = (clone $agreementQuery)->with('partner.location', 'project')->get();
        $activeAgreements = $agreements->where('status', 'active')->count();
        $pendingAgreements = $agreements->whereIn('workflow_status', ['submitted', 'validated'])->count();
        $endingSoon = $agreements
            ->filter(function (PartnershipAgreement $agreement) {
                if (! $agreement->end_date || $agreement->status === 'closed') {
                    return false;
                }

                return $agreement->end_date->between(now()->startOfDay(), now()->addDays(90)->endOfDay());
            })
            ->sortBy('end_date')
            ->values();

        $byType = (clone $partnerQuery)
            ->selectRaw("COALESCE(type, 'non_renseigne') as partner_type, count(*) as total")
            ->groupBy('partner_type')
            ->orderBy('partner_type')
            ->get()
            ->map(fn ($row) => ['type' => $row->partner_type, 'total' => (int) $row->total]);

        $recentPartners = (clone $partnerQuery)
            ->with('location')
            ->withCount('contacts', 'agreements')
            ->latest()
            ->limit(12)
            ->get();

        $projects = Project::query()
            ->visibleFor($request->user())
            ->orderBy('title')
            ->get(['id', 'title', 'status', 'location_id']);

        $donors = Donor::query()->orderBy('name')->limit(100)->get();

        return response()->json([
            'summary' => [
                'partners_total' => $partnersTotal,
                'contacts_total' => (clone $contactQuery)->count(),
                'agreements_total' => $agreements->count(),
                'active_agreements' => $activeAgreements,
                'pending_agreements' => $pendingAgreements,
                'ending_soon' => $endingSoon->count(),
                'agreements_value_usd' => round((float) $agreements->sum('value_amount'), 2),
                'donors_total' => Donor::query()->count(),
            ],
            'statistics' => [
                'by_type' => $byType,
                'ending_soon' => $endingSoon->take(12)->values(),
                'pending_agreements' => $agreements->whereIn('workflow_status', ['submitted', 'validated'])->take(12)->values(),
                'recent_partners' => $recentPartners,
            ],
            'projects' => $projects,
            'donors' => $donors,
        ]);
    }

    public function indexPartners(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'partnerships', 'read');

        $query = Partner::query()
            ->with('location')
            ->withCount('contacts', 'agreements')
            ->visibleFor($request->user());

        $this->applyListFilters(
            $query,
            $request,
            ['name', 'type', 'contact_name', 'email', 'phone'],
            ['created_at', 'name', 'type'],
            'created_at',
        );

        if (! blank($request->query('type'))) {
            $query->where('type', $request->query('type'));
        }

        $partners = $query->paginate($this->listLimit($request));

        return response()->json([
            'partners' => $partners->items(),
            'pagination' => $this->paginationMeta($partners),
            'meta' => $this->paginationMeta($partners),
        ]);
    }

    public function showPartner(Request $request, Partner $partner): JsonResponse
    {
        $this->authorizePartner($request, $partner, 'read');
        AuditLog::record($request, 'partner.view', $partner);

        return response()->json([
            'partner' => $partner->load([
                'location',
                'contacts' => fn ($query) => $query->orderByDesc('is_primary')->orderBy('name'),
                'agreements' => fn ($query) => $query->with('project')->latest()->limit(50),
            ])->loadCount('contacts', 'agreements'),
        ]);
    }

    public function storePartner(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'partnerships', 'create');

        $data = $this->partnerData($request);
        $data['location_id'] = $request->user()->isGlobalAdmin()
            ? ($data['location_id'] ?? $request->user()->location_id)
            : $request->user()->location_id;

        $partner = Partner::query()->create($data);
        AuditLog::record($request, 'partner.create', $partner);

        return response()->json(['partner' => $partner->load('location')], 201);
    }

    public function updatePartner(Request $request, Partner $partner): JsonResponse
    {
        $this->authorizePartner($request, $partner, 'update');

        $data = $this->partnerData($request);
        $data['location_id'] = $request->user()->isGlobalAdmin()
            ? ($data['location_id'] ?? $partner->location_id)
            : $partner->location_id;

        $partner->update($data);
        AuditLog::record($request, 'partner.update', $partner);

        return response()->json([
            'partner' => $partner->refresh()->load([
                'location',
                'contacts' => fn ($query) => $query->orderByDesc('is_primary')->orderBy('name'),
                'agreements' => fn ($query) => $query->with('project')->latest()->limit(50),
            ])->loadCount('contacts', 'agreements'),
        ]);
    }

    public function destroyPartner(Request $request, Partner $partner): JsonResponse
    {
        $this->authorizePartner($request, $partner, 'delete');
        abort_if($partner->agreements()->exists(), 422, 'Impossible de supprimer un partenaire avec des accords.');

        AuditLog::record($request, 'partner.delete', $partner);
        $partner->delete();

        return response()->json(['message' => 'Partenaire supprime.']);
    }

    public function indexContacts(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'partnerships', 'read');

        $query = PartnerContact::query()
            ->with('partner.location')
            ->whereHas('partner', fn ($builder) => $builder->visibleFor($request->user()));

        $this->applyListFilters(
            $query,
            $request,
            ['name', 'position', 'email', 'phone'],
            ['created_at', 'name', 'is_primary'],
            'created_at',
        );

        if (! blank($request->query('partner_id'))) {
            $query->where('partner_id', $request->query('partner_id'));
        }

        if ($request->boolean('primary_only')) {
            $query->where('is_primary', true);
        }

        $contacts = $query->paginate($this->listLimit($request));

        return response()->json([
            'contacts' => $contacts->items(),
            'pagination' => $this->paginationMeta($contacts),
            'meta' => $this->paginationMeta($contacts),
        ]);
    }

    public function storeContact(Request $request, Partner $partner): JsonResponse
    {
        $this->authorizeMenu($request, 'partnerships', 'create');
        $this->authorizePartner($request, $partner, 'read');

        $data = $this->contactData($request);
        if (! empty($data['is_primary'])) {
            $partner->contacts()->update(['is_primary' => false]);
        }

        $contact = $partner->contacts()->create($data);
        AuditLog::record($request, 'partner_contact.create', $contact);

        return response()->json(['contact' => $contact->load('partner')], 201);
    }

    public function updateContact(Request $request, PartnerContact $contact): JsonResponse
    {
        $this->authorizeMenu($request, 'partnerships', 'update');
        $this->authorizePartner($request, $contact->partner, 'read');

        $data = $this->contactData($request);
        if (! empty($data['is_primary'])) {
            $contact->partner->contacts()->whereKeyNot($contact->id)->update(['is_primary' => false]);
        }

        $contact->update($data);
        AuditLog::record($request, 'partner_contact.update', $contact);

        return response()->json(['contact' => $contact->refresh()->load('partner')]);
    }

    public function destroyContact(Request $request, PartnerContact $contact): JsonResponse
    {
        $this->authorizeMenu($request, 'partnerships', 'delete');
        $this->authorizePartner($request, $contact->partner, 'read');

        AuditLog::record($request, 'partner_contact.delete', $contact);
        $contact->delete();

        return response()->json(['message' => 'Contact supprime.']);
    }

    public function indexAgreements(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'partnerships', 'read');

        $query = PartnershipAgreement::query()
            ->with(['partner.location', 'project'])
            ->whereHas('partner', fn ($builder) => $builder->visibleFor($request->user()));

        $this->applyListFilters(
            $query,
            $request,
            ['code', 'title', 'agreement_type', 'status', 'workflow_status'],
            ['created_at', 'start_date', 'end_date', 'value_amount', 'title'],
            'created_at',
        );

        if (! blank($request->query('status'))) {
            $query->where('status', $request->query('status'));
        }

        if (! blank($request->query('workflow_status'))) {
            $query->where('workflow_status', $request->query('workflow_status'));
        }

        if (! blank($request->query('partner_id'))) {
            $query->where('partner_id', $request->query('partner_id'));
        }

        if ($request->boolean('ending_soon')) {
            $query->whereNotNull('end_date')
                ->where('status', '!=', 'closed')
                ->whereBetween('end_date', [now()->toDateString(), now()->addDays(90)->toDateString()]);
        }

        $agreements = $query->paginate($this->listLimit($request));

        return response()->json([
            'agreements' => $agreements->items(),
            'pagination' => $this->paginationMeta($agreements),
            'meta' => $this->paginationMeta($agreements),
        ]);
    }

    public function showAgreement(Request $request, PartnershipAgreement $agreement): JsonResponse
    {
        $this->authorizeMenu($request, 'partnerships', 'read');
        $this->authorizePartner($request, $agreement->partner, 'read');

        return response()->json([
            'agreement' => $agreement->load('partner.location', 'project'),
        ]);
    }

    public function storeAgreement(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'partnerships', 'create');

        $data = $this->agreementData($request);
        Partner::query()->visibleFor($request->user())->findOrFail($data['partner_id']);

        if (! blank($data['project_id'] ?? null)) {
            abort_unless(
                Project::query()->visibleFor($request->user())->whereKey($data['project_id'])->exists(),
                403,
                'Projet non autorise.',
            );
        }

        $data['code'] = blank($data['code'] ?? null) ? 'AGR-'.now()->format('Ymd').'-'.Str::upper(Str::random(4)) : $data['code'];
        $data['value_amount'] = $data['value_amount'] ?? 0;

        $agreement = PartnershipAgreement::query()->create($data);
        AuditLog::record($request, 'partnership_agreement.create', $agreement);

        return response()->json(['agreement' => $agreement->load('partner', 'project')], 201);
    }

    public function updateAgreement(Request $request, PartnershipAgreement $agreement): JsonResponse
    {
        $this->authorizeMenu($request, 'partnerships', 'update');
        $this->authorizePartner($request, $agreement->partner, 'read');

        $data = $this->agreementData($request, $agreement);
        Partner::query()->visibleFor($request->user())->findOrFail($data['partner_id']);

        if (! blank($data['project_id'] ?? null)) {
            abort_unless(
                Project::query()->visibleFor($request->user())->whereKey($data['project_id'])->exists(),
                403,
                'Projet non autorise.',
            );
        }

        $agreement->update($data);
        AuditLog::record($request, 'partnership_agreement.update', $agreement);

        return response()->json(['agreement' => $agreement->refresh()->load('partner', 'project')]);
    }

    public function destroyAgreement(Request $request, PartnershipAgreement $agreement): JsonResponse
    {
        $this->authorizeMenu($request, 'partnerships', 'delete');
        $this->authorizePartner($request, $agreement->partner, 'read');

        AuditLog::record($request, 'partnership_agreement.delete', $agreement);
        $agreement->delete();

        return response()->json(['message' => 'Accord supprime.']);
    }

    public function indexDonors(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'partnerships', 'read');

        $query = Donor::query();
        $this->applyListFilters(
            $query,
            $request,
            ['name', 'type', 'email', 'phone', 'country'],
            ['created_at', 'name', 'type', 'country'],
            'created_at',
        );

        $donors = $query->paginate($this->listLimit($request));

        return response()->json([
            'donors' => $donors->items(),
            'pagination' => $this->paginationMeta($donors),
            'meta' => $this->paginationMeta($donors),
        ]);
    }

    public function storeDonor(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'partnerships', 'create');

        $data = $this->donorData($request);
        $donor = Donor::query()->create($data);
        AuditLog::record($request, 'donor.create', $donor);

        return response()->json(['donor' => $donor], 201);
    }

    public function updateDonor(Request $request, Donor $donor): JsonResponse
    {
        $this->authorizeMenu($request, 'partnerships', 'update');

        $donor->update($this->donorData($request));
        AuditLog::record($request, 'donor.update', $donor);

        return response()->json(['donor' => $donor->refresh()]);
    }

    public function destroyDonor(Request $request, Donor $donor): JsonResponse
    {
        $this->authorizeMenu($request, 'partnerships', 'delete');
        AuditLog::record($request, 'donor.delete', $donor);
        $donor->delete();

        return response()->json(['message' => 'Bailleur supprime.']);
    }

    private function partnerData(Request $request): array
    {
        return $request->validate([
            'name' => ['required', 'string', 'max:180'],
            'type' => ['nullable', 'string', 'max:100'],
            'contact_name' => ['nullable', 'string', 'max:180'],
            'email' => ['nullable', 'email', 'max:191'],
            'phone' => ['nullable', 'string', 'max:80'],
            'location_id' => ['nullable', 'exists:locations,id'],
        ]);
    }

    private function contactData(Request $request): array
    {
        return $request->validate([
            'name' => ['required', 'string', 'max:180'],
            'position' => ['nullable', 'string', 'max:140'],
            'email' => ['nullable', 'email', 'max:191'],
            'phone' => ['nullable', 'string', 'max:80'],
            'is_primary' => ['nullable', 'boolean'],
        ]);
    }

    private function agreementData(Request $request, ?PartnershipAgreement $agreement = null): array
    {
        return $request->validate([
            'partner_id' => ['required', 'exists:partners,id'],
            'project_id' => ['nullable', 'exists:projects,id'],
            'code' => ['nullable', 'string', 'max:80', Rule::unique('partnership_agreements', 'code')->ignore($agreement)],
            'title' => ['required', 'string', 'max:220'],
            'agreement_type' => ['nullable', 'string', 'max:100'],
            'start_date' => ['nullable', 'date'],
            'end_date' => ['nullable', 'date', 'after_or_equal:start_date'],
            'value_amount' => ['nullable', 'numeric', 'min:0'],
            'currency' => ['required', Rule::in(['USD', 'CDF'])],
            'status' => ['required', Rule::in(['draft', 'active', 'expired', 'closed'])],
            'workflow_status' => ['required', Rule::in(['draft', 'submitted', 'validated', 'approved', 'rejected', 'archived'])],
        ]);
    }

    private function donorData(Request $request): array
    {
        return $request->validate([
            'name' => ['required', 'string', 'max:180'],
            'type' => ['nullable', 'string', 'max:100'],
            'email' => ['nullable', 'email', 'max:191'],
            'phone' => ['nullable', 'string', 'max:80'],
            'country' => ['nullable', 'string', 'max:120'],
            'notes' => ['nullable', 'string'],
        ]);
    }

    private function authorizePartner(Request $request, Partner $partner, string $ability): void
    {
        $this->authorizeMenu($request, 'partnerships', $ability);
        abort_unless(
            Partner::query()->visibleFor($request->user())->whereKey($partner->id)->exists(),
            403,
            'Partenaire non autorise.',
        );
    }
}
