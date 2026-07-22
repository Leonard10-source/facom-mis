<?php

namespace App\Models;

use App\Models\Concerns\HasGovernance;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class PurchaseRequest extends Model
{
    use HasFactory, HasGovernance;

    protected $fillable = ['project_id', 'location_id', 'request_number', 'title', 'justification', 'estimated_amount', 'currency', 'needed_by', 'status', 'workflow_status', 'created_by', 'updated_by'];

    protected function casts(): array
    {
        return [
            'estimated_amount' => 'decimal:2',
            'needed_by' => 'date',
        ];
    }

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }

    public function location(): BelongsTo
    {
        return $this->belongsTo(Location::class);
    }

    public function lines(): HasMany
    {
        return $this->hasMany(PurchaseRequestLine::class);
    }

    public function orders(): HasMany
    {
        return $this->hasMany(PurchaseOrder::class);
    }

    public function scopeVisibleFor(Builder $query, User $user): Builder
    {
        return $user->isGlobalAdmin() ? $query : $query->where('location_id', $user->location_id);
    }
}
