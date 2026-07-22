<?php

namespace App\Models;

use App\Models\Concerns\HasGovernance;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class TrainingAttendance extends Model
{
    use HasFactory, HasGovernance;

    protected $fillable = ['training_participant_id', 'attendance_date', 'status', 'notes', 'created_by', 'updated_by'];

    protected function casts(): array
    {
        return ['attendance_date' => 'date'];
    }

    public function participant(): BelongsTo
    {
        return $this->belongsTo(TrainingParticipant::class, 'training_participant_id');
    }
}
