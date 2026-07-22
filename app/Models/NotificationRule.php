<?php

namespace App\Models;

use App\Models\Concerns\HasGovernance;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class NotificationRule extends Model
{
    use HasFactory, HasGovernance;

    protected $fillable = ['location_id', 'module_key', 'rule_name', 'trigger_event', 'severity', 'channels', 'condition_notes', 'is_active', 'created_by', 'updated_by'];

    protected function casts(): array
    {
        return [
            'channels' => 'array',
            'is_active' => 'boolean',
        ];
    }

    public function location(): BelongsTo
    {
        return $this->belongsTo(Location::class);
    }

    public function recipients(): HasMany
    {
        return $this->hasMany(NotificationRecipient::class);
    }

    public function alerts(): HasMany
    {
        return $this->hasMany(CriticalAlert::class);
    }

    public function scopeVisibleFor(Builder $query, User $user): Builder
    {
        return $user->isGlobalAdmin() ? $query : $query->where('location_id', $user->location_id);
    }
}
