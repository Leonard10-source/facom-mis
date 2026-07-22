<?php

namespace App\Models;

use App\Models\Concerns\HasGovernance;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class BeneficiaryDocument extends Model
{
    use HasFactory, HasGovernance;

    protected $fillable = [
        'beneficiary_id',
        'document_type',
        'file_path',
        'original_name',
        'validation_status',
        'created_by',
        'updated_by',
    ];

    public function beneficiary(): BelongsTo
    {
        return $this->belongsTo(Beneficiary::class);
    }
}
