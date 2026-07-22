#!/usr/bin/env sh
# Build app first, then nginx from the same Vite assets baked into the app image.
set -eu
cd "$(dirname "$0")/.."

docker compose build app
docker compose build nginx
