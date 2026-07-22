# Phase 6 - Operations DevOps FACOM MIS

## Demarrage Docker local/staging

```bash
cp .env.production.example .env
php artisan key:generate --show
docker compose up -d --build
docker compose exec app php artisan migrate --force
docker compose exec app php artisan db:seed --force
```

Application: `http://127.0.0.1:8080`

Healthchecks:

```bash
curl http://127.0.0.1:8080/up
curl http://127.0.0.1:8080/healthz
```

## Production

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
RUN_MIGRATIONS=true docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d app
sh scripts/smoke-test.sh
```

Nginx est prevu derriere TLS termine par un reverse proxy, load balancer ou certificat institutionnel. Les assets `/build/*` sont caches un an.

## Queues

```bash
docker compose ps queue
docker compose logs -f queue
php artisan queue:failed
```

Queues utilisees: `default`, `notifications`, `exports`.

## Backup

```bash
BACKUP_DIR=/backups/facom-mis sh scripts/backup.sh
```

Restauration:

```bash
sh scripts/restore.sh /backups/facom-mis/YYYYmmdd-HHMMSS
```

Plan cron recommande:

```cron
0 2 * * * cd /var/www/html && BACKUP_DIR=/backups/facom-mis sh scripts/backup.sh >> storage/logs/backup.log 2>&1
```

## Monitoring Minimal

- Uptime: `GET /healthz`
- Alertes: indisponibilite > 2 minutes, 5xx > 10/min, disque > 85%, queue bloquee, backup absent depuis 24h
- Logs: `LOG_CHANNEL=daily`, retention 14 jours
- Sentry: definir `SENTRY_LARAVEL_DSN` lorsque le projet Sentry est cree

## Tests De Charge

```bash
k6 run tests/load/login.js
k6 run tests/load/dashboard.js
k6 run tests/load/beneficiaries.js
```

Variables utiles:

```bash
BASE_URL=https://facom.example.org FACOM_TEST_EMAIL=... FACOM_TEST_PASSWORD=... VUS=100 DURATION=3m k6 run tests/load/dashboard.js
```
