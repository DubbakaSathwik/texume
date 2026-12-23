#!/usr/bin/env bash
# Starts everything the backend tests need: MongoDB and the compiler.
# Needs Docker. Usage: scripts/test-services.sh start | stop
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
secret="local-test-secret-local-test-secret"

stop() {
  docker rm -f texume-test-mongo texume-test-compiler >/dev/null 2>&1 || true
}

wait_for() {
  for _ in $(seq 60); do
    if curl -s -o /dev/null -m 2 "$2"; then echo "$1 ready"; return; fi
    sleep 1
  done
  echo "$1 did not start" >&2
  exit 1
}

case "${1:-}" in
  stop) stop ;;
  start)
    stop
    docker run -d --name texume-test-mongo --tmpfs /data/db -p 127.0.0.1:27018:27017 mongo:8.0 >/dev/null
    docker image inspect texume-compiler >/dev/null 2>&1 || docker build -t texume-compiler --target compiler "$root"
    docker run -d --name texume-test-compiler -p 127.0.0.1:8100:10000 \
      -e PORT=10000 -e COMPILER_SHARED_SECRET="$secret" texume-compiler >/dev/null
    wait_for compiler http://127.0.0.1:8100/health
    wait_for mongodb http://127.0.0.1:27018/
    ;;
  *) echo "usage: $0 start | stop" >&2; exit 2 ;;
esac
