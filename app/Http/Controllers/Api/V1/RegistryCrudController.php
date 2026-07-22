<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\ApprovalRequest;
use App\Models\Asset;
use App\Models\AuditLog;
use App\Models\Beneficiary;
use App\Models\BiSnapshot;
use App\Models\Budget;
use App\Models\CommunicationMessage;
use App\Models\CommunityFeedback;
use App\Models\CriticalAlert;
use App\Models\DocumentFolder;
use App\Models\GisLayer;
use App\Models\Indicator;
use App\Models\ManagedDocument;
use App\Models\MobileDevice;
use App\Models\Partner;
use App\Models\Project;
use App\Models\PublicPost;
use App\Models\PurchaseRequest;
use App\Models\RiskRegister;
use App\Models\SecurityIncident;
use App\Models\TrainingSession;
use App\Models\Warehouse;
use App\Support\AuthorizesMenuAccess;
use App\Support\RegistryPayloadGuard;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;

class RegistryCrudController extends Controller
{
    use AuthorizesMenuAccess;

    /**
     * @return array{0: class-string<Model>, 1: string}
     */
    private function resolve(string $module): array
    {
        return match ($module) {
            'projects' => [Project::class, 'projects'],
            'meal' => [Indicator::class, 'meal'],
            'beneficiaries' => [Beneficiary::class, 'beneficiaries'],
            'finance' => [Budget::class, 'finance'],
            'risks' => [RiskRegister::class, 'risks'],
            'procurement' => [PurchaseRequest::class, 'procurement'],
            'documents' => [ManagedDocument::class, 'documents'],
            'documents-folders' => [DocumentFolder::class, 'documents'],
            'training' => [TrainingSession::class, 'training'],
            'assets' => [Asset::class, 'assets'],
            'portal' => [PublicPost::class, 'portal'],
            'notifications' => [CriticalAlert::class, 'notifications'],
            'workflow' => [ApprovalRequest::class, 'workflow'],
            'communication' => [CommunicationMessage::class, 'communication'],
            'feedback' => [CommunityFeedback::class, 'feedback'],
            'mobile' => [MobileDevice::class, 'mobile'],
            'logistics' => [Warehouse::class, 'logistics'],
            'partnerships' => [Partner::class, 'partnerships'],
            'gis' => [GisLayer::class, 'gis'],
            'audit' => [SecurityIncident::class, 'audit'],
            'executive' => [BiSnapshot::class, 'executive'],
            default => throw ValidationException::withMessages([
                'module' => ['Module registre non supporté.'],
            ]),
        };
    }

    public function show(Request $request, string $module, int $id): JsonResponse
    {
        [$modelClass, $menuKey] = $this->resolve($module);
        $this->authorizeMenu($request, $menuKey, 'read');

        $record = $this->findRecord($modelClass, $id);

        AuditLog::record($request, $module.'.view', $record);

        return response()->json(['record' => $record]);
    }

    public function update(Request $request, string $module, int $id): JsonResponse
    {
        [$modelClass, $menuKey] = $this->resolve($module);
        $this->authorizeMenu($request, $menuKey, 'update');

        /** @var Model $record */
        $record = $this->findRecord($modelClass, $id);
        $payload = RegistryPayloadGuard::sanitize($request, $record, $menuKey);

        if ($payload === []) {
            throw ValidationException::withMessages([
                'payload' => ['Aucune donnee modifiable autorisee pour cette mise a jour registre.'],
            ]);
        }

        $record->fill($payload);
        $record->save();

        AuditLog::record($request, $module.'.update', $record);

        return response()->json(['record' => $record->fresh()]);
    }

    public function destroy(Request $request, string $module, int $id): JsonResponse
    {
        [$modelClass, $menuKey] = $this->resolve($module);
        $this->authorizeMenu($request, $menuKey, 'delete');

        /** @var Model $record */
        $record = $this->findRecord($modelClass, $id);

        AuditLog::record($request, $module.'.delete', $record);
        $record->delete();

        return response()->json([
            'action' => 'deleted',
            'message' => 'Enregistrement supprimé avec succès.',
        ]);
    }

    /**
     * @param  class-string<Model>  $modelClass
     */
    private function findRecord(string $modelClass, int $id): Model
    {
        $query = $modelClass::query();

        if (method_exists($modelClass, 'scopeVisibleFor')) {
            $query->visibleFor(request()->user());
        }

        return $query->findOrFail($id);
    }
}
