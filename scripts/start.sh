#!/bin/bash
# Runs the API and the LaTeX compiler side by side in one container.
#
# People's LaTeX is untrusted, so the keys are kept away from it:
#   compiler  gets a clean environment without any keys, and only this container can reach it
#   LaTeX     runs as user 10001, which cannot read the memory or environment of the others
#   API       has the keys, and runs as user 10002 without any admin rights
set -euo pipefail

port=8123
secret="$(head -c 48 /dev/urandom | base64 -w0)" # new at every start, never leaves this container
path=/usr/local/bin:/usr/bin:/bin

cd /srv/compiler
(
  for name in $(compgen -e); do unset "$name"; done
  export PATH="$path" LANG=C.UTF-8 PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
  export COMPILER_SHARED_SECRET="$secret"
  exec .venv/bin/uvicorn app.main:create_app --factory --host 127.0.0.1 --port $port --no-access-log
) &
compiler=$!

cd /srv/backend
COMPILER_URL="http://127.0.0.1:$port" COMPILER_SHARED_SECRET="$secret" SITE_FOLDER=/srv/site \
  HOME=/tmp setpriv --reuid=10002 --regid=10002 --clear-groups --no-new-privs \
  --inh-caps=-all .venv/bin/uvicorn app.main:create_app --factory --host 0.0.0.0 \
  --port "${PORT:-10000}" --no-access-log &
api=$!

trap 'kill -TERM $api $compiler 2>/dev/null || true' TERM INT
# If either one stops, stop the container, so that Render starts a fresh one.
code=0
wait -n || code=$?
kill -TERM $api $compiler 2>/dev/null || true
wait || true
exit "$code"
