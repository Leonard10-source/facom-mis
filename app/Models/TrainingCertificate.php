<?php

namespace App\Models;

use App\Models\Concerns\HasGovernance;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class TrainingCertificate extends Model
{
    use HasFactory, HasGovernance;

    protected $fillable = ['training_participant_id', 'certificate_number', 'issued_at', 'status', 'file_path', 'created_by', 'updated_by'];

    protected function casts(): array
    {
        return ['issued_at' => 'date'];
    }

    public function participant(): BelongsTo
    {
        return $this->belongsTo(TrainingParticipant::class, 'training_participant_id');
    }
}
