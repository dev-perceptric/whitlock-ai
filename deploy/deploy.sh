#!/usr/bin/env bash
# Runs on the OVH server from GitHub Actions after the repo is copied to /docker/whitlock.
# Creates secrets once, writes .env, builds the app and starts the stack (project "whitlock").
set -euo pipefail
cd /docker/whitlock/deploy

umask 077
add_secret() { touch secrets.env; grep -q "^$1=" secrets.env || { echo "$1=$(openssl rand -hex 32)" >> secrets.env; echo "Added $1"; }; }
add_secret POSTGRES_PASSWORD
add_secret APP_DB_PASSWORD
add_secret CONNECTOR_KEY
# app.env is optional and only lives on the server: ANTHROPIC_API_KEY=..., S3_*, CLARITIA_*, GOOGLE_*, MS_*
{ cat settings.env secrets.env; [ -f app.env ] && cat app.env; true; } > .env
# A running container keeps the backup.sh it started with. Its checksum in the container's settings makes `up` below
# start a new one when the script changes, and leave it alone when it doesn't.
printf '\nBACKUP_SCRIPT_SUM=%s\n' "$(sha256sum backup.sh | cut -d' ' -f1)" >> .env
chmod +x db-init.sh backup.sh

COMPOSE=(docker compose -p whitlock -f docker-compose.yaml)
"${COMPOSE[@]}" config -q
"${COMPOSE[@]}" pull -q --ignore-buildable
"${COMPOSE[@]}" build -q db app
# Start the database first and add pgvector (needs the database superuser) before the app
# runs its migrations, so the app can add the vector column.
"${COMPOSE[@]}" up -d --wait db
"${COMPOSE[@]}" exec -T db psql -v ON_ERROR_STOP=1 -U postgres -d whitlock -c "CREATE EXTENSION IF NOT EXISTS vector"
"${COMPOSE[@]}" up -d --remove-orphans

for i in $(seq 1 40); do
	if "${COMPOSE[@]}" exec -T app wget -qO- http://127.0.0.1:3000/login >/dev/null 2>&1; then
		echo "Whitlock is up"; break
	fi
	[ "$i" = 40 ] && { "${COMPOSE[@]}" logs --tail 80 app; exit 1; }
	sleep 3
done
# Every deploy builds here and leaves build files behind: 27 GB by 29 December. Drop the ones nothing has used for 3
# days. This only touches build files, and a deploy still counts when it fails.
docker builder prune -af --filter until=72h | tail -n 1 || true
"${COMPOSE[@]}" ps --format 'table {{.Service}}\t{{.Status}}'
