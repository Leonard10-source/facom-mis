<?php

namespace App\Models;

use App\Models\Concerns\HasGovernance;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class BiSnapshot extends Model
{
    use HasFactory, HasGovernance;

    protected $fillable = ['location_id', 'period', 'scope', 'metrics', 'generated_at', 'created_by', 'updated_by'];

    protected function casts(): array
    {
        return [
            'metrics' => 'array',
            'generated_at' => 'datetime',
        ];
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
