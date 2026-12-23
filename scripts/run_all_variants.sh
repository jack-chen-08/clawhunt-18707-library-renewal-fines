#!/usr/bin/env bash
# 跑四组变体并把原始输出落到 evidence/：patchA、patchB（应红）、alt1、alt2（应全绿）。
set -uo pipefail
cd "$(dirname "$0")/.."

run_variant() {
  local name="$1" dir="$2"
  rm -rf .workvariant
  mkdir -p .workvariant
  cp -r starter/library .workvariant/library
  cp -r reference/. .workvariant/library/
  cp -r "variants/${dir}/." .workvariant/library/
  APP_DIR=.workvariant/library npx vitest run --reporter=verbose > "evidence/${name}.txt" 2>&1
  local code=$?
  echo "${name} exit=${code} -> evidence/${name}.txt"
  grep -E "^\s*Tests\s+" "evidence/${name}.txt" | tail -1
}

run_variant patchA patchA
run_variant patchB patchB
run_variant alt1 alt1
run_variant alt2 alt2
rm -rf .workvariant
