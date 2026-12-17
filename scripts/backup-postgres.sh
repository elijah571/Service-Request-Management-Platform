#!/bin/sh
set -eu

: "${DATABASE_URL:?DATABASE_URL is required}"
backup_dir="${BACKUP_DIR:-/backups}"
retention_days="${BACKUP_RETENTION_DAYS:-7}"
mkdir -p "$backup_dir"
chmod 700 "$backup_dir"
umask 077

timestamp="$(date -u +%Y%m%dT%H%M%SZ)"
backup_file="$backup_dir/srm-$timestamp.dump"
pg_dump --format=custom --no-owner --no-privileges --dbname="$DATABASE_URL" --file="$backup_file"
pg_restore --list "$backup_file" >/dev/null
find "$backup_dir" -type f -name 'srm-*.dump' -mtime "+$retention_days" -delete
echo "Backup verified: $backup_file"
