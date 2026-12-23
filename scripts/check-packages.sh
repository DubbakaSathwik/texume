#!/usr/bin/env bash
# Looks for known security problems in the packages that run in production.
set -euo pipefail
cd "$(dirname "$0")/.."
npm audit --prefix frontend --omit=dev --audit-level=moderate

# Accepted findings, with reasons, are in docs/SECURITY.md.
accepted=(--ignore-vuln CVE-2026-137940)
for part in backend compiler; do
  list="$(mktemp)"
  uv export --quiet --frozen --no-dev --no-emit-project --project "$part" --output-file "$list"
  uvx pip-audit==2.10.1 --disable-pip --require-hashes --requirement "$list" "${accepted[@]}"
done
