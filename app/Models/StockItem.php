<?php

namespace App\Models;

use App\Models\Concerns\HasGovernance;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class StockItem extends Model
{
    use HasFactory, HasGovernance;

    protected $fillable = ['warehouse_id', 'sku', 'name', 'category', 'unit', 'quantity_on_hand', 'minimum_quantity', 'unit_cost', 'currency', 'created_by', 'updated_by'];

    protected function casts(): array
    {
        return [
            'quantity_on_hand' => 'decimal:2',
            'minimum_quantity' => 'decimal:2',
            'unit_cost' => 'decimal:2',
        ];
    }

    public function warehouse(): BelongsTo
    {
        return $this->belongsTo(Warehouse::class);
    }

    public function movements(): HasMany
    {
        return $this->hasMany(StockMovement::class);
    }

    public function scopeVisibleFor(Builder $query, User $user): Builder
    {
        return $query->whereHas('warehouse', fn ($query) => $query->visibleFor($user));
    }
}
