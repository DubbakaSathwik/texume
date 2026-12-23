#!/usr/bin/env bash
# Runs the compiler's checks and tests inside its own image, with the LaTeX the live service has.
set -euo pipefail
cd "$(dirname "$0")/.."
docker run --rm --volume "$PWD/compiler:/src:ro" --env UV_PROJECT_ENVIRONMENT=/tmp/venv \
  --env RUFF_NO_CACHE=true --env MYPY_CACHE_DIR=/dev/null ${DOCKER_EXTRA:-} \
  --workdir /src texume-compiler sh -c '
    uv="/opt/uv/bin/uv"
    $uv sync --frozen --quiet
    $uv run --frozen ruff check . && $uv run --frozen ruff format --check . &&
    $uv run --frozen mypy && $uv run --frozen pytest -q -p no:cacheprovider'
