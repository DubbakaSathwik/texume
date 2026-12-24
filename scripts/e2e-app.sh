#!/usr/bin/env bash
# Runs the real image, as Render would, for the browser tests. Uses a new throwaway database.
# Needs the image "texume" and scripts/test-services.sh start. AI answers come from e2e/fake-ai.mjs.
set -euo pipefail
docker rm -f texume-e2e >/dev/null 2>&1 || true
exec docker run --rm --name texume-e2e --network host --memory 512m \
  -e PORT=3100 -e APP_ENV=test -e MIGRATE_ON_START=true \
  -e MONGODB_URI=mongodb://127.0.0.1:27018 -e MONGODB_DB_NAME="texume_e2e_$(date +%s)" \
  -e GEMINI_API_KEY=not-a-real-key -e GEMINI_BASE_URL=http://127.0.0.1:8200/v1 \
  -e GROQ_API_KEY=not-a-real-key -e GROQ_BASE_URL=http://127.0.0.1:8200/v1 \
  -e NVIDIA_API_KEY=not-a-real-key -e NVIDIA_BASE_URL=http://127.0.0.1:8200/v1 \
  -e ADDRESS_REQUESTS_PER_MINUTE=100000 texume
