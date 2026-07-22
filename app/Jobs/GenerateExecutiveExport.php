<?php

namespace App\Jobs;

use App\Models\BiExport;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\Storage;

class GenerateExecutiveExport implements ShouldQueue
{
    use Queueable;

    public int $tries = 2;

    public function __construct(public int $exportId, public array $metrics)
    {
        $this->onQueue('exports');
    }

    public function handle(): void
    {
        $export = BiExport::query()->find($this->exportId);

        if (! $export) {
            return;
        }

        $rows = [['Section', 'Indicateur', 'Valeur']];
        foreach ($this->metrics as $section => $values) {
            foreach ((array) $values as $key => $value) {
                $rows[] = [$section, $key, is_scalar($value) ? $value : json_encode($value)];
            }
        }

        $csv = collect($rows)
            ->map(fn ($row) => collect($row)->map(fn ($value) => '"'.str_replace('"', '""', (string) $value).'"')->implode(','))
            ->implode("\n");

        $path = 'exports/executive/executive-summary-'.$export->id.'-'.now()->format('YmdHis').'.csv';
        Storage::disk('local')->put($path, $csv);

        $export->forceFill([
            'file_path' => $path,
            'status' => 'generated',
            'generated_at' => now(),
        ])->save();
    }
}
