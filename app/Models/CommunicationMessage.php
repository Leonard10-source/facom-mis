<?php

namespace App\Models;

use App\Models\Concerns\HasGovernance;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class CommunicationMessage extends Model
{
    use HasFactory, HasGovernance;

    protected $fillable = ['communication_group_id', 'sender_id', 'location_id', 'subject', 'body', 'priority', 'status', 'sent_at', 'created_by', 'updated_by'];

    protected function casts(): array
    {
        return ['sent_at' => 'datetime'];
    }

    public function group(): BelongsTo
    {
        return $this->belongsTo(CommunicationGroup::class, 'communication_group_id');
    }

    public function sender(): BelongsTo
    {
        return $this->belongsTo(User::class, 'sender_id');
    }

    public function location(): BelongsTo
    {
        return $this->belongsTo(Location::class);
    }

    public function recipients(): HasMany
    {
        return $this->hasMany(MessageRecipient::class);
    }

    public function scopeVisibleFor(Builder $query, User $user): Builder
    {
        return $user->isGlobalAdmin() ? $query : $query->where('location_id', $user->location_id);
    }
}
