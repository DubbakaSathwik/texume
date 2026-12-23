#!/usr/bin/env bash
# Rebuilds src/lib/api/schema.d.ts from the backend's own description of its API.
set -euo pipefail
cd "$(dirname "$0")/.."
file="$(mktemp --suffix .json)"
trap 'rm -f "$file"' EXIT
(cd ../backend && uv run -q python -m scripts.openapi) >"$file"
npx openapi-typescript "$file" -o src/lib/api/schema.d.ts --default-non-nullable=false
