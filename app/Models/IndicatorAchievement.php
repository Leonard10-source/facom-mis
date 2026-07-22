<?php

namespace App\Models;

use App\Models\Concerns\HasGovernance;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class IndicatorAchievement extends Model
{
    use HasFactory, HasGovernance;

    protected $fillable = ['indicator_id', 'period', 'achieved_value', 'reported_at', 'location_id', 'comments', 'created_by', 'updated_by'];

    protected function casts(): array
    {
        return [
            'achieved_value' => 'decimal:2',
            'reported_at' => 'date',
        ];
    }

    public function indicator(): BelongsTo
    {
        return $this->belongsTo(Indicator::class);
    }

    public function location(): BelongsTo
    {
        return $this->belongsTo(Location::class);
    }
}
