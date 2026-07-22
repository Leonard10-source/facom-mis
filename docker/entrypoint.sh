#!/usr/bin/env sh
set -eu

cd /var/www/html

# Evite la page blanche SPA si un fichier Vite "hot" a ete copie dans l'image.
rm -f public/hot

mkdir -p storage/app/private storage/framework/cache storage/framework/sessions storage/framework/views storage/logs bootstrap/cache

php artisan package:discover --ansi --no-interaction
php artisan storage:link --force --no-interaction || true

if [ "${APP_ENV:-production}" = "production" ]; then
    php artisan config:cache --no-interaction
    php artisan route:cache --no-interaction
    php artisan view:cache --no-interaction
else
    php artisan config:clear --no-interaction || true
fi

if [ "${RUN_MIGRATIONS:-false}" = "true" ]; then
    php artisan migrate --force --no-interaction
fi

exec "$@"
