<?php

namespace App\Models;

use App\Models\Concerns\HasGovernance;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class GisFeature extends Model
{
    use HasFactory, HasGovernance;

    protected $fillable = ['gis_layer_id', 'location_id', 'project_id', 'name', 'feature_type', 'latitude', 'longitude', 'risk_level', 'properties', 'status', 'created_by', 'updated_by'];

    protected function casts(): array
    {
        return [
            'latitude' => 'decimal:7',
            'longitude' => 'decimal:7',
            'properties' => 'array',
        ];
    }

    public function layer(): BelongsTo
    {
        return $this->belongsTo(GisLayer::class, 'gis_layer_id');
    }

    public function location(): BelongsTo
    {
        return $this->belongsTo(Location::class);
    }

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }

    public function scopeVisibleFor(Builder $query, User $user): Builder
    {
        return $query->whereHas('layer', fn ($query) => $query->visibleFor($user));
    }
}
