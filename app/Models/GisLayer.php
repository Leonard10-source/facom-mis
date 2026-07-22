<?php

namespace App\Models;

use App\Models\Concerns\HasGovernance;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class GisLayer extends Model
{
    use HasFactory, HasGovernance;

    protected $fillable = ['location_id', 'code', 'name', 'layer_type', 'description', 'is_public', 'created_by', 'updated_by'];

    protected function casts(): array
    {
        return ['is_public' => 'boolean'];
    }

    public function location(): BelongsTo
    {
        return $this->belongsTo(Location::class);
    }

    public function features(): HasMany
    {
        return $this->hasMany(GisFeature::class);
    }

    public function scopeVisibleFor(Builder $query, User $user): Builder
    {
        return $user->isGlobalAdmin() ? $query : $query->where('location_id', $user->location_id);
    }
}
