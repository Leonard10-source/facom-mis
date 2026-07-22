<?php

namespace App\Models;

use App\Models\Concerns\HasGovernance;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Activity extends Model
{
    use HasFactory, HasGovernance;

    protected $fillable = ['project_id', 'location_id', 'title', 'description', 'planned_start_date', 'planned_end_date', 'actual_start_date', 'actual_end_date', 'progress', 'status', 'created_by', 'updated_by'];

    protected function casts(): array
    {
        return [
            'planned_start_date' => 'date',
            'planned_end_date' => 'date',
            'actual_start_date' => 'date',
            'actual_end_date' => 'date',
        ];
    }

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }
}
