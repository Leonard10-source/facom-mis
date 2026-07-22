<?php

namespace App\Support;

use App\Models\User;
use Illuminate\Support\Facades\File;

class ExportBranding
{
    public const ORG_NAME = 'Fondation Actions Communes';

    public const SYSTEM_NAME = 'FACOM MIS';

    public const PHONES = [
        '+243815244969',
        '+243848593585',
    ];

    public const EMAILS = [
        'acomfdt@gmail.com',
        'sg.facomrdc@gmail.com',
    ];

    public static function logoAbsolutePath(): ?string
    {
        foreach ([
            public_path('brand/logo_facom.jpeg'),
            base_path('logo/logo_facom.jpeg'),
        ] as $path) {
            if (is_string($path) && File::isFile($path)) {
                return $path;
            }
        }

        return null;
    }

    public static function logoDataUri(): ?string
    {
        $path = self::logoAbsolutePath();
        if (! $path) {
            return null;
        }

        $binary = File::get($path);
        if ($binary === false || $binary === '') {
            return null;
        }

        return 'data:image/jpeg;base64,'.base64_encode($binary);
    }

    public static function logoJpeg(): ?array
    {
        $path = self::logoAbsolutePath();
        if (! $path) {
            return null;
        }

        $binary = File::get($path);
        if ($binary === false || $binary === '') {
            return null;
        }

        $size = @getimagesizefromstring($binary);
        if (! is_array($size) || empty($size[0]) || empty($size[1])) {
            return null;
        }

        return [
            'binary' => $binary,
            'width' => (int) $size[0],
            'height' => (int) $size[1],
        ];
    }

    public static function generationLocation(?User $user): string
    {
        if (! $user) {
            return 'Non precisee';
        }

        if (method_exists($user, 'isGlobalAdmin') && $user->isGlobalAdmin()) {
            return $user->location?->name
                ? $user->location->name.' (acces global)'
                : 'Siege / Perimetre global';
        }

        return $user->location?->name ?: 'Localisation non rattachee';
    }

    /**
     * Keep only operational metadata for the document body.
     * Branding, contacts and generation location stay in the letterhead.
     *
     * @param  array<string, mixed>  $metadata
     * @return array<string, mixed>
     */
    public static function enrichMetadata(array $metadata, ?User $user = null): array
    {
        unset(
            $metadata['Organisation'],
            $metadata['Systeme'],
            $metadata['Localisation de generation'],
            $metadata['Contacts telephoniques'],
            $metadata['Contacts email'],
        );

        return $metadata;
    }

    public static function footerText(): string
    {
        return 'Document officiel FACOM MIS — genere par le systeme d\'information de '
            .self::ORG_NAME
            .'. Sortie authentique du systeme. Diffusion reservee aux utilisateurs autorises. Tous droits reserves.';
    }

    /**
     * @return array{phones: list<string>, emails: list<string>, org: string, system: string}
     */
    public static function contactBlock(): array
    {
        return [
            'org' => self::ORG_NAME,
            'system' => self::SYSTEM_NAME,
            'phones' => self::PHONES,
            'emails' => self::EMAILS,
        ];
    }
}
