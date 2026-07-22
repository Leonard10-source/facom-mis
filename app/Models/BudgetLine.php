<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class BudgetLine extends Model
{
    use HasFactory;

    protected $fillable = ['budget_id', 'code', 'label', 'category', 'planned_amount', 'revised_amount'];

    public function budget(): BelongsTo
    {
        return $this->belongsTo(Budget::class);
    }
}
