#!/usr/bin/env bash
# Runs on the server from GitHub Actions ("Load case library"). See docs/CASE-LIBRARY.md.
# Usage: cases.sh check | load [courts] | stop
set -euo pipefail
cd /docker/whitlock/deploy

ACTION=${1:-check}
COURTS=${2:-appeals}
NAME=whitlock-cases-load
# The default courts take about 16 GB. The rest is room for the load itself and for the server.
NEED_GB=${CASES_NEED_GB:-40}
COMPOSE=(docker compose -p whitlock -f docker-compose.yaml --profile cases)

free_gb() { df --output=avail -BG "$(docker info -f '{{.DockerRootDir}}')" | tail -1 | tr -dc 0-9; }
running() { [ -n "$(docker ps -q -f "name=^$NAME\$")" ]; }

case "$ACTION" in
check)
	echo "Free disk: $(free_gb) GB. Processors: $(nproc)."
	free -g | head -2
	"${COMPOSE[@]}" exec -T db psql -U postgres -d whitlock \
		-c "SELECT id, snapshot, opinions, loaded_at FROM case_library_courts ORDER BY id" \
		-c "SELECT pg_size_pretty(sum(pg_total_relation_size(relid))) AS size FROM pg_stat_user_tables WHERE relname LIKE 'case\_library\_%'"
	if running; then echo "A load is running."; else echo "No load is running."; fi
	docker logs --tail 15 "$NAME" 2>&1 || true
	;;
load)
	if running; then echo "A load is already running."; exit 1; fi
	if [ "$(free_gb)" -lt "$NEED_GB" ]; then echo "Only $(free_gb) GB of disk is free. A load needs $NEED_GB GB."; exit 1; fi
	"${COMPOSE[@]}" build -q cases
	docker rm "$NAME" >/dev/null 2>&1 || true
	"${COMPOSE[@]}" run -d --no-deps --name "$NAME" cases "$COURTS"
	sleep 20
	docker logs "$NAME"
	echo "The load has started. Run this again with \"check\" to follow it."
	;;
stop)
	if running; then docker stop "$NAME"; else echo "No load is running."; fi
	;;
*)
	echo "Use check, load or stop."; exit 1
	;;
esac
