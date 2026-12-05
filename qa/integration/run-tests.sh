#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
mkdir -p reports/integration
# Start the real API with the original authentication middleware.
pnpm --filter @expense-tracker/api exec tsx tests/support/pytest-integration-server.ts > reports/integration/api.log 2>&1 &
api_pid=$!
trap 'kill "$api_pid" 2>/dev/null || true; wait "$api_pid" 2>/dev/null || true' EXIT
ready=0
for _ in $(seq 1 60); do
  if curl --fail --silent --max-time 1 http://127.0.0.1:4041/health >/dev/null; then ready=1; break; fi
  if ! kill -0 "$api_pid" 2>/dev/null; then break; fi
  sleep 1
done
if [[ "$ready" != 1 ]]; then echo 'Integration API could not start; see api.log' >&2; exit 1; fi
python -m pytest qa/integration --require-integration -ra --junitxml=reports/integration/results.xml 2>&1 | tee reports/integration/pytest-console.log
# Explicitly reject a skipped or empty integration run as a CI quality gate.
python - <<'PY'
import xml.etree.ElementTree as ET
cases = list(ET.parse('reports/integration/results.xml').iter('testcase'))
assert cases and all(case.find('skipped') is None for case in cases), 'Required integration tests were skipped or absent'
PY
