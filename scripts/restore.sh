#!/usr/bin/env sh
set -eu

BACKUP_PATH="${1:-}"
if [ -z "${BACKUP_PATH}" ] || [ ! -d "${BACKUP_PATH}" ]; then
    echo "Usage: scripts/restore.sh /backups/facom-mis/YYYYmmdd-HHMMSS" >&2
    exit 1
fi

: "${DB_HOST:=mysql}"
: "${DB_PORT:=3306}"
: "${DB_DATABASE:=facom_mis}"
: "${DB_USERNAME:=facom_mis}"
: "${DB_PASSWORD:?DB_PASSWORD is required for restore}"

WORK_DIR="$(mktemp -d)"
trap 'rm -rf "${WORK_DIR}"' EXIT

if [ -f "${BACKUP_PATH}/database.sql.gz.enc" ]; then
    : "${BACKUP_ENCRYPTION_KEY:?BACKUP_ENCRYPTION_KEY is required for encrypted restore}"
    openssl enc -d -aes-256-cbc -pbkdf2 -pass "pass:${BACKUP_ENCRYPTION_KEY}" -in "${BACKUP_PATH}/database.sql.gz.enc" -out "${WORK_DIR}/database.sql.gz"
else
    cp "${BACKUP_PATH}/database.sql.gz" "${WORK_DIR}/database.sql.gz"
fi

if [ -f "${BACKUP_PATH}/storage.tar.gz.enc" ]; then
    : "${BACKUP_ENCRYPTION_KEY:?BACKUP_ENCRYPTION_KEY is required for encrypted restore}"
    openssl enc -d -aes-256-cbc -pbkdf2 -pass "pass:${BACKUP_ENCRYPTION_KEY}" -in "${BACKUP_PATH}/storage.tar.gz.enc" -out "${WORK_DIR}/storage.tar.gz"
else
    cp "${BACKUP_PATH}/storage.tar.gz" "${WORK_DIR}/storage.tar.gz"
fi

echo "Restoring database ${DB_DATABASE} from ${BACKUP_PATH}"
gunzip -c "${WORK_DIR}/database.sql.gz" | mysql \
    --host="${DB_HOST}" \
    --port="${DB_PORT}" \
    --user="${DB_USERNAME}" \
    --password="${DB_PASSWORD}" \
    "${DB_DATABASE}"

echo "Restoring storage from ${BACKUP_PATH}"
tar -xzf "${WORK_DIR}/storage.tar.gz" -C .

php artisan config:clear
php artisan cache:clear
php artisan view:clear

echo "Restore completed"
