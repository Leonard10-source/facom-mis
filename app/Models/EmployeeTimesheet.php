<?php

namespace App\Models;

use App\Models\Concerns\HasGovernance;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class EmployeeTimesheet extends Model
{
    use HasFactory, HasGovernance;

    protected $fillable = ['employee_id', 'project_id', 'timesheet_date', 'hours', 'activity_summary', 'status', 'created_by', 'updated_by'];

    protected function casts(): array
    {
        return [
            'timesheet_date' => 'date',
            'hours' => 'decimal:2',
        ];
    }

    public function employee(): BelongsTo
    {
        return $this->belongsTo(Employee::class);
    }

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }

    public function scopeVisibleFor(Builder $query, User $user): Builder
    {
        return $query->whereHas('employee', fn ($employeeQuery) => $employeeQuery->visibleFor($user));
    }
}
