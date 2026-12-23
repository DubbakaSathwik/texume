#!/usr/bin/env bash
# Copies the database to a file, or puts a copy back. Needs Docker.
#   scripts/backup.sh save
#   scripts/backup.sh restore backups/<file> <new database name>
# It asks for the connection string, so that the password stays out of your command history.
set -euo pipefail
cd "$(dirname "$0")/.."
name="${DB_NAME:-texume}"
mkdir -p backups
chmod 700 backups

case "${1:-}" in
  save) ;;
  restore)
    [ -f "${2:-}" ] && [ -n "${3:-}" ] || { echo "Give the file and a new database name" >&2; exit 2; }
    [ "$3" != "$name" ] || { echo "Restore into a new name, so nothing is overwritten" >&2; exit 2; }
    ;;
  *) echo "usage: $0 save | restore <file> <new database name>" >&2; exit 2 ;;
esac

read -rsp "MongoDB connection string: " uri
echo
settings="$(mktemp)"
trap 'rm -f "$settings"' EXIT
printf 'uri: "%s"\n' "$uri" >"$settings"
tools=(docker run --rm --interactive --network host --user "$(id -u):$(id -g)" --volume "$settings:/settings.yaml:ro")

if [ "$1" = save ]; then
  file="backups/$name-$(date -u +%Y%m%d-%H%M%S).gz"
  (umask 077 && "${tools[@]}" --entrypoint mongodump mongo:8.0 --config /settings.yaml --db "$name" --archive --gzip >"$file.part")
  mv "$file.part" "$file"
  echo "Saved $file. It holds personal data, so keep it private."
else
  "${tools[@]}" --entrypoint mongorestore mongo:8.0 --config /settings.yaml --archive --gzip \
    --nsInclude "$name.*" --nsFrom "$name.*" --nsTo "$3.*" <"$2"
  echo "Restored into the database $3"
fi
