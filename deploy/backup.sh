#!/bin/sh
# Nightly database backup. Runs in the "backup" service (postgres image).
# Writes /backups/whitlock-YYYYMMDD.dump (pg_dump custom format) once a day and
# deletes dumps older than 30 days. The app copies new dumps to cloud storage
# when S3_BUCKET is set (lib/backups.ts). The case library's rows are left out: they are
# public and can be loaded again (docs/CASE-LIBRARY.md).
set -eu
export PGPASSWORD="$POSTGRES_PASSWORD"
while true; do
	name="/backups/whitlock-$(date -u +%Y%m%d).dump"
	if [ ! -f "$name" ]; then
		if pg_dump -h db -U postgres -d whitlock -Fc --exclude-table-data='case_library_*' -f "$name.part"; then
			mv "$name.part" "$name"
			echo "backup: wrote $name"
		else
			rm -f "$name.part"
			echo "backup: pg_dump failed" >&2
		fi
	fi
	find /backups -name 'whitlock-*.dump' -mtime +30 -delete
	sleep 3600
done
