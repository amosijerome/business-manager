#!/bin/sh
set -eu
set -o pipefail
umask 077

: "${MYSQL_HOST:?MYSQL_HOST is required}"
: "${MYSQL_USER:?MYSQL_USER is required}"
: "${MYSQL_PASSWORD:?MYSQL_PASSWORD is required}"
: "${MYSQL_DATABASE:?MYSQL_DATABASE is required}"
: "${BACKUP_ENCRYPTION_KEY:?BACKUP_ENCRYPTION_KEY is required}"

MYSQL_PORT="${MYSQL_PORT:-3306}"
BACKUP_RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-35}"
BACKUP_DIR="${BACKUP_DIR:-/backups}"
mkdir -p "$BACKUP_DIR"

backup_once() {
  timestamp="$(date -u +%Y%m%dT%H%M%SZ)"
  plain_tmp="$BACKUP_DIR/.bmos-$timestamp.sql.gz"
  encrypted_tmp="$BACKUP_DIR/.bmos-$timestamp.sql.gz.enc.partial"
  final_tmp="$BACKUP_DIR/.bmos-$timestamp.final.partial"
  final_file="$BACKUP_DIR/bmos-$timestamp.sql.gz.enc"
  trap 'rm -f "$plain_tmp" "$encrypted_tmp" "$final_tmp"' EXIT INT TERM

  printf 'Starting encrypted BMOS database backup at %s\n' "$timestamp"
  MYSQL_PWD="$MYSQL_PASSWORD" mysqldump \
    --host="$MYSQL_HOST" \
    --port="$MYSQL_PORT" \
    --user="$MYSQL_USER" \
    --single-transaction \
    --routines \
    --events \
    --triggers \
    "$MYSQL_DATABASE" | gzip -c > "$plain_tmp"

  openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt \
    -in "$plain_tmp" \
    -out "$encrypted_tmp" \
    -pass env:BACKUP_ENCRYPTION_KEY
  mac_key="$(printf '%s' 'BMOS database backup authentication v1' \
    | openssl dgst -sha256 -hmac "$BACKUP_ENCRYPTION_KEY" -binary \
    | openssl base64 -A)"
  mac="$(openssl dgst -sha256 -hmac "$mac_key" "$encrypted_tmp" | awk '{print $NF}')"
  printf '%s\n' "$mac" > "$final_tmp"
  cat "$encrypted_tmp" >> "$final_tmp"
  mv "$final_tmp" "$final_file"
  rm -f "$plain_tmp"
  rm -f "$encrypted_tmp"
  find "$BACKUP_DIR" -type f -name 'bmos-*.sql.gz.enc' -mtime "+$BACKUP_RETENTION_DAYS" -delete
  printf 'Encrypted BMOS database backup completed: %s\n' "$final_file"
  trap - EXIT INT TERM
}

while :; do
  backup_once
  sleep 86400
done
