#!/usr/bin/env bash
set -uo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
LOG_DIR="$ROOT_DIR/build-logs"
mkdir -p "$LOG_DIR"
cd "$ROOT_DIR"

run_check() {
  local name="$1"
  shift
  local log="$LOG_DIR/${name}.log"
  local exit_file="$LOG_DIR/${name}.exit"
  printf 'Running %s...\n' "$name"
  "$@" >"$log" 2>&1
  local status=$?
  printf '%s\n' "$status" >"$exit_file"
  if [[ $status -eq 0 ]]; then
    printf 'PASS %s\n' "$name"
  else
    printf 'FAIL %s (see %s)\n' "$name" "$log"
  fi
  return 0
}

run_check format pnpm format:check
run_check lint pnpm lint
run_check typecheck pnpm typecheck
run_check test pnpm test
run_check build pnpm build

node scripts/write-verification-report.mjs

failed=0
for name in format lint typecheck test build; do
  if [[ ! -f "$LOG_DIR/${name}.exit" ]] || [[ "$(cat "$LOG_DIR/${name}.exit")" != "0" ]]; then
    failed=1
  fi
done

exit "$failed"
