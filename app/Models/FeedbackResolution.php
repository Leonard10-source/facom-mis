<?php

namespace App\Models;

use App\Models\Concerns\HasGovernance;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class FeedbackResolution extends Model
{
    use HasFactory, HasGovernance;

    protected $fillable = ['community_feedback_id', 'resolved_by', 'resolution_type', 'resolution_summary', 'corrective_actions', 'complainant_notified', 'resolved_at', 'created_by', 'updated_by'];

    protected function casts(): array
    {
        return [
            'complainant_notified' => 'boolean',
            'resolved_at' => 'datetime',
        ];
    }

    public function feedback(): BelongsTo
    {
        return $this->belongsTo(CommunityFeedback::class, 'community_feedback_id');
    }

    public function resolver(): BelongsTo
    {
        return $this->belongsTo(User::class, 'resolved_by');
    }
}
