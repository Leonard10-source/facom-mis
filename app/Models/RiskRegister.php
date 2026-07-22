<?php

namespace App\Models;

use App\Models\Concerns\HasGovernance;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class RiskRegister extends Model
{
    use HasFactory, HasGovernance;

    protected $fillable = ['project_id', 'location_id', 'risk_code', 'title', 'category', 'description', 'likelihood', 'impact', 'risk_score', 'owner_name', 'status', 'workflow_status', 'created_by', 'updated_by'];

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }

    public function location(): BelongsTo
    {
        return $this->belongsTo(Location::class);
    }

    public function mitigations(): HasMany
    {
        return $this->hasMany(RiskMitigation::class);
    }

    public function controls(): HasMany
    {
        return $this->hasMany(ComplianceControl::class);
    }

    public function scopeVisibleFor(Builder $query, User $user): Builder
    {
        return $user->isGlobalAdmin() ? $query : $query->where('location_id', $user->location_id);
    }
}
