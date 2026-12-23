#!/usr/bin/env bash
# 把参考解覆盖到 starter 副本上，生成 .work/library 供验证使用（不改动 starter 本体）。
set -euo pipefail
cd "$(dirname "$0")/.."
rm -rf .work
mkdir -p .work
cp -r starter/library .work/library
cp -r reference/. .work/library/
echo "reference overlay applied -> .work/library"
