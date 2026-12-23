#!/usr/bin/env bash
# Runs the real backend for the browser tests, on a new throwaway database.
# Needs scripts/test-services.sh start. AI answers come from frontend/e2e/fake-ai.mjs.
set -euo pipefail
cd "$(dirname "$0")/../backend"
export APP_ENV=test
export MONGODB_URI=mongodb://127.0.0.1:27018
export MONGODB_DB_NAME="texume_e2e_$(date +%s)"
export FIREBASE_PROJECT_ID=demo-texume
export FIREBASE_SERVICE_ACCOUNT_JSON=
export FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099
export CORS_ALLOWED_ORIGINS=http://localhost:3100
export COMPILER_URL=http://127.0.0.1:8100
export COMPILER_SHARED_SECRET=local-test-secret-local-test-secret
export NVIDIA_API_KEY=not-a-real-key
export ADDRESS_REQUESTS_PER_MINUTE=100000 # every test comes from this computer
export AI_BASE_URL=http://127.0.0.1:8200/v1
export NO_PROXY="127.0.0.1,localhost${NO_PROXY:+,$NO_PROXY}"
uv run python -m migrations.run
exec uv run uvicorn app.main:create_app --factory --port 8000
