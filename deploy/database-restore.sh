#!/bin/sh
set -eu
set -o pipefail
umask 077

: "${MYSQL_HOST:?MYSQL_HOST is required}"
: "${MYSQL_USER:?MYSQL_USER is required}"
: "${MYSQL_PASSWORD:?MYSQL_PASSWORD is required}"
: "${MYSQL_DATABASE:?MYSQL_DATABASE is required}"
: "${BACKUP_ENCRYPTION_KEY:?BACKUP_ENCRYPTION_KEY is required}"

backup_file="${1:?Pass the encrypted backup file path as the first argument}"
if [ ! -f "$backup_file" ]; then
  printf 'Backup file not found: %s\n' "$backup_file" >&2
  exit 1
fi

temporary_dump="$(mktemp)"
temporary_cipher="$(mktemp)"
trap 'rm -f "$temporary_dump" "$temporary_cipher"' EXIT INT TERM
IFS= read -r expected_mac < "$backup_file" || {
  printf 'Backup header is missing or invalid.\n' >&2
  exit 1
}
tail -n +2 "$backup_file" > "$temporary_cipher"
mac_key="$(printf '%s' 'BMOS database backup authentication v1' \
  | openssl dgst -sha256 -hmac "$BACKUP_ENCRYPTION_KEY" -binary \
  | openssl base64 -A)"
actual_mac="$(openssl dgst -sha256 -hmac "$mac_key" "$temporary_cipher" | awk '{print $NF}')"
if [ "$actual_mac" != "$expected_mac" ]; then
  printf 'Backup integrity check failed; database was not changed.\n' >&2
  exit 1
fi

openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -in "$temporary_cipher" \
  -pass env:BACKUP_ENCRYPTION_KEY | gzip -dc > "$temporary_dump"
MYSQL_PWD="$MYSQL_PASSWORD" mysql \
  --host="$MYSQL_HOST" \
  --port="${MYSQL_PORT:-3306}" \
  --user="$MYSQL_USER" \
  "$MYSQL_DATABASE" < "$temporary_dump"
printf 'Database restore completed from %s\n' "$backup_file"
