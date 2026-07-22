<?php

namespace App\Models;

use App\Models\Concerns\HasGovernance;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ComplianceControl extends Model
{
    use HasFactory, HasGovernance;

    protected $fillable = ['risk_register_id', 'location_id', 'control_code', 'title', 'standard', 'frequency', 'last_checked_at', 'next_due_at', 'result', 'findings', 'created_by', 'updated_by'];

    protected function casts(): array
    {
        return [
            'last_checked_at' => 'date',
            'next_due_at' => 'date',
        ];
    }

    public function risk(): BelongsTo
    {
        return $this->belongsTo(RiskRegister::class, 'risk_register_id');
    }

    public function location(): BelongsTo
    {
        return $this->belongsTo(Location::class);
    }

    public function scopeVisibleFor(Builder $query, User $user): Builder
    {
        return $user->isGlobalAdmin() ? $query : $query->where('location_id', $user->location_id);
    }
}
