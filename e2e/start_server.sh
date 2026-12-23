#!/usr/bin/env bash
# e2e 起服脚本：重置参考解副本 → 构建前端 → 起后端(3111)+预览(4173)，供 Playwright webServer 使用。
set -euo pipefail
cd "$(dirname "$0")/.."
bash scripts/make_ref.sh >/dev/null
rm -f .work/e2e.db .work/e2e.db-wal .work/e2e.db-shm
npx vite build --config .work/library/web/vite.config.ts >/dev/null

PORT=3111 DB_PATH="$PWD/.work/e2e.db" DB_RESET=1 node .work/library/server/index.js &
SERVER_PID=$!
npx vite preview --config .work/library/web/vite.config.ts &
PREVIEW_PID=$!

cleanup() {
  kill "$SERVER_PID" "$PREVIEW_PID" 2>/dev/null || true
}
trap cleanup EXIT INT TERM

wait -n || true
