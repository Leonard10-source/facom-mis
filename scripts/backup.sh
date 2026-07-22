#!/usr/bin/env sh
set -eu

BACKUP_DIR="${BACKUP_DIR:-/backups/facom-mis}"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-30}"
TIMESTAMP="$(date +%Y%m%d-%H%M%S)"
TARGET_DIR="${BACKUP_DIR}/${TIMESTAMP}"

mkdir -p "${TARGET_DIR}"

: "${DB_HOST:=mysql}"
: "${DB_PORT:=3306}"
: "${DB_DATABASE:=facom_mis}"
: "${DB_USERNAME:=facom_mis}"
: "${DB_PASSWORD:?DB_PASSWORD is required for backup}"

echo "Starting FACOM MIS backup ${TIMESTAMP}"

mysqldump \
    --host="${DB_HOST}" \
    --port="${DB_PORT}" \
    --user="${DB_USERNAME}" \
    --password="${DB_PASSWORD}" \
    --single-transaction \
    --quick \
    --routines \
    --triggers \
    "${DB_DATABASE}" | gzip > "${TARGET_DIR}/database.sql.gz"

tar -czf "${TARGET_DIR}/storage.tar.gz" storage/app storage/framework/views 2>/dev/null || tar -czf "${TARGET_DIR}/storage.tar.gz" storage/app

if [ -n "${BACKUP_ENCRYPTION_KEY:-}" ]; then
    openssl enc -aes-256-cbc -salt -pbkdf2 -pass "pass:${BACKUP_ENCRYPTION_KEY}" -in "${TARGET_DIR}/database.sql.gz" -out "${TARGET_DIR}/database.sql.gz.enc"
    openssl enc -aes-256-cbc -salt -pbkdf2 -pass "pass:${BACKUP_ENCRYPTION_KEY}" -in "${TARGET_DIR}/storage.tar.gz" -out "${TARGET_DIR}/storage.tar.gz.enc"
    rm "${TARGET_DIR}/database.sql.gz" "${TARGET_DIR}/storage.tar.gz"
fi

find "${BACKUP_DIR}" -mindepth 1 -maxdepth 1 -type d -mtime "+${RETENTION_DAYS}" -exec rm -rf {} \;

echo "Backup completed: ${TARGET_DIR}"
