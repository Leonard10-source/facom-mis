<?php

namespace App\Support;

class ExportCellSanitizer
{
    /**
     * Neutralise les formules Excel/CSV (=, +, -, @, tab, CR).
     */
    public static function sanitize(mixed $value): string
    {
        $text = (string) $value;

        if ($text === '') {
            return $text;
        }

        if (preg_match('/^[=+\-@\t\r]/', $text) === 1) {
            return "'".$text;
        }

        return $text;
    }
}
