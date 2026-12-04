#!/usr/bin/env bash
set -euo pipefail

MODE="${1:-}"
IMAGE="${FIDELITY_IMAGE:-zerosheet-fidelity:local}"

usage() {
  echo "Usage: $0 <raster|update|smoke|all>" >&2
  exit 1
}

case "$MODE" in
  raster)
    INNER_CMD="npx vitest run --config fidelity/vitest.raster.config.ts"
    ;;
  update)
    INNER_CMD="npx tsx fidelity/update-baselines.ts"
    ;;
  smoke)
    INNER_CMD="npx playwright test --config fidelity/playwright.config.ts"
    ;;
  all)
    INNER_CMD="npx vitest run --config fidelity/vitest.raster.config.ts && npx playwright test --config fidelity/playwright.config.ts"
    ;;
  *)
    usage
    ;;
esac

if [ "${FIDELITY_SKIP_BUILD:-0}" != "1" ]; then
  docker build --platform linux/arm64 -f Dockerfile.fidelity -t "$IMAGE" .
fi

exec docker run --rm \
  --platform linux/arm64 \
  --init \
  --ipc=host \
  -v "$PWD:/app" \
  -v /app/node_modules \
  -w /app \
  "$IMAGE" \
  bash -lc "$INNER_CMD"
