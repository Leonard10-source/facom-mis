<?php

namespace App\Models;

use App\Models\Concerns\HasGovernance;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Donor extends Model
{
    use HasFactory, HasGovernance;

    protected $fillable = ['name', 'type', 'email', 'phone', 'country', 'notes', 'created_by', 'updated_by'];
}
