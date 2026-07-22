<?php

namespace App\Models;

use App\Models\Concerns\HasGovernance;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class NotificationDelivery extends Model
{
    use HasFactory, HasGovernance;

    protected $fillable = ['critical_alert_id', 'notification_rule_id', 'notification_recipient_id', 'channel', 'recipient', 'status', 'error_message', 'sent_at', 'created_by', 'updated_by'];

    protected function casts(): array
    {
        return ['sent_at' => 'datetime'];
    }

    public function alert(): BelongsTo
    {
        return $this->belongsTo(CriticalAlert::class, 'critical_alert_id');
    }

    public function rule(): BelongsTo
    {
        return $this->belongsTo(NotificationRule::class, 'notification_rule_id');
    }

    public function notificationRecipient(): BelongsTo
    {
        return $this->belongsTo(NotificationRecipient::class);
    }
}
