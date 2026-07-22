<?php

namespace App\Jobs;

use App\Models\NotificationDelivery;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;

class ProcessNotificationDelivery implements ShouldQueue
{
    use Queueable;

    public int $tries = 3;

    public function __construct(public int $deliveryId)
    {
        $this->onQueue('notifications');
    }

    public function handle(): void
    {
        $delivery = NotificationDelivery::query()->find($this->deliveryId);

        if (! $delivery || $delivery->status !== 'queued') {
            return;
        }

        // External email/SMS/WhatsApp transports plug in here; in-app delivery is complete once persisted.
        $delivery->forceFill([
            'status' => 'sent',
            'sent_at' => now(),
            'error_message' => null,
        ])->save();
    }
}
