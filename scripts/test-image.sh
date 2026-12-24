#!/usr/bin/env bash
# Starts the whole app in production mode, under the memory limit of Render's free plan, and checks
# that LaTeX's user cannot reach the keys. Needs the image "texume" and test-services.sh start.
set -euo pipefail
cd "$(dirname "$0")/.."
name=texume-image-test
trap 'docker rm -f $name >/dev/null 2>&1 || true' EXIT
docker rm -f $name >/dev/null 2>&1 || true
docker run -d --name $name --network host --memory 512m --memory-swap 512m \
  -e PORT=3300 -e APP_ENV=production -e MIGRATE_ON_START=true \
  -e MONGODB_URI=mongodb://127.0.0.1:27018 -e MONGODB_DB_NAME="texume_image_$(date +%s)" \
  -e GEMINI_API_KEY=not-a-real-key -e GROQ_API_KEY=not-a-real-key -e NVIDIA_API_KEY=not-a-real-key texume >/dev/null

WAIT_MINUTES=1 node scripts/check-live.mjs http://localhost:3300

echo "As LaTeX's user (10001):"
docker exec --user 10001 $name env -i /bin/bash -c '
  others=0
  for process in /proc/[0-9]*; do
    [ "$(stat -c %u "$process" 2>/dev/null)" = 10001 ] && continue
    [ -d "$process" ] || continue
    others=$((others + 1))
    if cat "$process/environ" >/dev/null 2>&1; then echo "FAIL can read $process"; exit 1; fi
  done
  [ "$others" -ge 3 ] || { echo "FAIL expected 3 programs, saw $others"; exit 1; }
  for folder in /srv/backend /srv/compiler; do
    if ls "$folder" >/dev/null 2>&1; then echo "FAIL can open $folder"; exit 1; fi
  done
  echo "ok   cannot read the other programs or their folders"'

echo "The compiler program:"
docker exec $name env -i /bin/bash -euc '
  id="$(pgrep -u 0 -f "[u]vicorn.*--host 127.0.0.1")"
  given="$(tr "\0" "\n" <"/proc/$id/environ")"
  [[ "$given" == *COMPILER_SHARED_SECRET* ]] || { echo "FAIL could not look"; exit 1; }
  if [[ "$given" =~ MONGODB|_API_KEY ]]; then echo "FAIL has the keys"; exit 1; fi
  echo "ok   was never given the keys"'

echo "Stopping either program stops the container, so Render can restart it:"
docker exec $name env -i /bin/bash -c 'kill "$(pgrep -u 0 -f "[u]vicorn.*--host 127.0.0.1")"'
timeout 20 docker wait $name >/dev/null
echo "ok   stopped"
