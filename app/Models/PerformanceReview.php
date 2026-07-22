<?php

namespace App\Models;

use App\Models\Concerns\HasGovernance;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PerformanceReview extends Model
{
    use HasFactory, HasGovernance;

    protected $fillable = ['employee_id', 'review_period', 'reviewer_name', 'score', 'strengths', 'improvement_plan', 'next_review_due_at', 'status', 'created_by', 'updated_by'];

    protected function casts(): array
    {
        return [
            'score' => 'decimal:2',
            'next_review_due_at' => 'date',
        ];
    }

    public function employee(): BelongsTo
    {
        return $this->belongsTo(Employee::class);
    }

    public function scopeVisibleFor(Builder $query, User $user): Builder
    {
        return $query->whereHas('employee', fn ($employeeQuery) => $employeeQuery->visibleFor($user));
    }
}
