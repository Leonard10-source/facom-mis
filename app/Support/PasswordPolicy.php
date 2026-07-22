<?php

namespace App\Support;

use Illuminate\Validation\Rules\Password;

class PasswordPolicy
{
    public static function rules(bool $confirmed = false): array
    {
        $config = config('facom_security.password', []);
        $rule = Password::min((int) ($config['min'] ?? 12));

        if ($config['require_mixed_case'] ?? true) {
            $rule = $rule->mixedCase();
        }
        if ($config['require_numbers'] ?? true) {
            $rule = $rule->numbers();
        }
        if ($config['require_symbols'] ?? true) {
            $rule = $rule->symbols();
        }
        if ($config['uncompromised'] ?? false) {
            $rule = $rule->uncompromised();
        }

        $rules = ['string', $rule];
        if ($confirmed) {
            $rules[] = 'confirmed';
        }

        return $rules;
    }

    public static function summary(): array
    {
        $config = config('facom_security.password', []);

        return [
            'min' => (int) ($config['min'] ?? 12),
            'require_mixed_case' => (bool) ($config['require_mixed_case'] ?? true),
            'require_numbers' => (bool) ($config['require_numbers'] ?? true),
            'require_symbols' => (bool) ($config['require_symbols'] ?? true),
            'uncompromised' => (bool) ($config['uncompromised'] ?? false),
            'max_age_days' => (int) ($config['max_age_days'] ?? 90),
            'description' => sprintf(
                'Minimum %d caracteres, majuscules/minuscules, chiffres et symboles. Rotation tous les %d jours.',
                (int) ($config['min'] ?? 12),
                (int) ($config['max_age_days'] ?? 90),
            ),
        ];
    }
}
