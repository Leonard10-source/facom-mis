<?php

namespace App\Models;

use App\Models\Concerns\HasGovernance;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class WorkflowDefinition extends Model
{
    use HasFactory, HasGovernance;

    protected $fillable = ['location_id', 'module_key', 'name', 'description', 'trigger_event', 'is_active', 'created_by', 'updated_by'];

    protected function casts(): array
    {
        return ['is_active' => 'boolean'];
    }

    public function location(): BelongsTo
    {
        return $this->belongsTo(Location::class);
    }

    public function steps(): HasMany
    {
        return $this->hasMany(WorkflowStep::class)->orderBy('step_order');
    }

    public function requests(): HasMany
    {
        return $this->hasMany(ApprovalRequest::class);
    }

    public function scopeVisibleFor(Builder $query, User $user): Builder
    {
        return $user->isGlobalAdmin() ? $query : $query->where('location_id', $user->location_id);
    }
}
