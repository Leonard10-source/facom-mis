#!/usr/bin/env sh
set -eu

BASE_URL="${BASE_URL:-http://127.0.0.1:8080}"

check_url() {
    path="$1"
    expected="$2"
    status="$(curl -k -s -o /tmp/facom-smoke-response.txt -w "%{http_code}" "${BASE_URL}${path}")"

    if [ "${status}" != "${expected}" ]; then
        echo "Smoke test failed for ${path}: expected ${expected}, got ${status}" >&2
        cat /tmp/facom-smoke-response.txt >&2 || true
        exit 1
    fi

    echo "OK ${path} -> ${status}"
}

check_url "/up" "200"
check_url "/healthz" "200"
check_url "/api/public/portal" "200"

echo "FACOM MIS smoke tests passed"
