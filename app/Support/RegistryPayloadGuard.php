<?php

namespace App\Support;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\Request;

class RegistryPayloadGuard
{
    /** @var list<string> */
    public const GUARDED_FIELDS = [
        'id',
        'created_by',
        'updated_by',
        'deleted_at',
        'created_at',
        'updated_at',
        'workflow_status',
        'approved_by',
        'approved_at',
        'rejected_by',
        'rejected_at',
        'file_path',
        'storage_disk',
        'disk',
        'password',
        'remember_token',
        'email_verified_at',
        'mfa_secret',
        'mfa_enabled',
        'mfa_confirmed_at',
        'failed_login_attempts',
        'locked_at',
        'locked_reason',
        'locked_by',
        'must_change_password',
        'password_changed_at',
    ];

    /** @var list<string> */
    private const PRIVILEGED_STATUS_VALUES = [
        'approved',
        'posted',
        'published',
        'closed',
        'validated',
        'completed',
    ];

    public static function sanitize(Request $request, Model $record, string $menuKey): array
    {
        $payload = $request->only($record->getFillable());

        foreach (self::GUARDED_FIELDS as $field) {
            unset($payload[$field]);
        }

        $user = $request->user();

        if (! $user?->isGlobalAdmin()) {
            unset($payload['location_id']);
        }

        if (! $user?->canAccess($menuKey, 'approve')) {
            unset($payload['workflow_status']);
            if (isset($payload['status']) && in_array(strtolower((string) $payload['status']), self::PRIVILEGED_STATUS_VALUES, true)) {
                unset($payload['status']);
            }
        } else {
            // Workflow transitions stay on dedicated approve endpoints.
            unset($payload['workflow_status']);
        }

        return $payload;
    }
}
