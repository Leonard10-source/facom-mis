<?php

namespace App\Models;

use App\Models\Concerns\HasGovernance;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class CommunityFeedback extends Model
{
    use HasFactory, HasGovernance;

    protected $fillable = ['feedback_channel_id', 'location_id', 'beneficiary_id', 'case_number', 'feedback_type', 'category', 'priority', 'status', 'complainant_name', 'complainant_contact', 'is_anonymous', 'is_sensitive', 'summary', 'details', 'received_at', 'closed_at', 'created_by', 'updated_by'];

    protected function casts(): array
    {
        return [
            'is_anonymous' => 'boolean',
            'is_sensitive' => 'boolean',
            'received_at' => 'datetime',
            'closed_at' => 'datetime',
        ];
    }

    public function channel(): BelongsTo
    {
        return $this->belongsTo(FeedbackChannel::class, 'feedback_channel_id');
    }

    public function location(): BelongsTo
    {
        return $this->belongsTo(Location::class);
    }

    public function beneficiary(): BelongsTo
    {
        return $this->belongsTo(Beneficiary::class);
    }

    public function assignments(): HasMany
    {
        return $this->hasMany(FeedbackAssignment::class);
    }

    public function resolutions(): HasMany
    {
        return $this->hasMany(FeedbackResolution::class);
    }

    public function scopeVisibleFor(Builder $query, User $user): Builder
    {
        return $user->isGlobalAdmin() ? $query : $query->where('location_id', $user->location_id);
    }
}
