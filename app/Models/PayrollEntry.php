<?php

namespace App\Models;

use App\Models\Concerns\HasGovernance;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PayrollEntry extends Model
{
    use HasFactory, HasGovernance;

    protected $fillable = ['employee_id', 'period', 'gross_pay', 'deductions', 'net_pay', 'currency', 'status', 'notes', 'created_by', 'updated_by'];

    protected function casts(): array
    {
        return [
            'gross_pay' => 'decimal:2',
            'deductions' => 'decimal:2',
            'net_pay' => 'decimal:2',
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
