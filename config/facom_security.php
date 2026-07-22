<?php

return [
    'password' => [
        'min' => 12,
        'require_mixed_case' => true,
        'require_numbers' => true,
        'require_symbols' => true,
        'uncompromised' => (bool) env('FACOM_PASSWORD_UNCOMPROMISED', false),
        'max_age_days' => (int) env('FACOM_PASSWORD_MAX_AGE_DAYS', 90),
        'enforce_change' => (bool) env('FACOM_ENFORCE_PASSWORD_CHANGE', false),
    ],

    'mfa' => [
        'required_roles' => ['Super Admin', 'Admin'],
        'issuer' => env('FACOM_MFA_ISSUER', 'FACOM MIS'),
        'code_period' => 30,
        'code_digits' => 6,
        'enforce' => (bool) env('FACOM_MFA_ENFORCE', false),
    ],

    'trust_proxies' => env('FACOM_TRUST_PROXIES', '*'),

    'alerts' => [
        'failed_logins_per_ip' => (int) env('FACOM_ALERT_FAILED_IP', 8),
        'failed_logins_per_account' => (int) env('FACOM_ALERT_FAILED_ACCOUNT', 5),
        'window_minutes' => (int) env('FACOM_ALERT_WINDOW_MINUTES', 60),
        'cooldown_minutes' => (int) env('FACOM_ALERT_COOLDOWN_MINUTES', 60),
    ],
];
