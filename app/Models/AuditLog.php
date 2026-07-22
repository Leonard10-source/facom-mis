<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Http\Request;

class AuditLog extends Model
{
    use HasFactory;

    protected $fillable = [
        'user_id',
        'location_id',
        'action',
        'auditable_type',
        'auditable_id',
        'ip_address',
        'user_agent',
        'metadata',
    ];

    protected function casts(): array
    {
        return [
            'metadata' => 'array',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function location(): BelongsTo
    {
        return $this->belongsTo(Location::class);
    }

    public static function record(Request $request, string $action, ?Model $auditable = null, array $metadata = [], ?int $actorUserId = null): void
    {
        $user = $request->user();
        $userId = $actorUserId ?? $user?->id;
        $locationId = $user?->location_id;

        if (! $locationId && $auditable instanceof User) {
            $locationId = $auditable->location_id;
        }

        if (! $locationId && $userId) {
            $locationId = User::query()->whereKey($userId)->value('location_id');
        }

        self::query()->create([
            'user_id' => $userId,
            'location_id' => $locationId,
            'action' => $action,
            'auditable_type' => $auditable ? $auditable::class : null,
            'auditable_id' => $auditable?->getKey(),
            'ip_address' => $request->ip(),
            'user_agent' => (string) $request->userAgent(),
            'metadata' => $metadata,
        ]);
    }
}
