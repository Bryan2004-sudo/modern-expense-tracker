#!/usr/bin/env bash
# Run only with a disposable PostgreSQL database created specifically for QA.
set -euo pipefail
cd "$(dirname "$0")/../.."
export NODE_ENV=test
export QA_RUN_INTEGRATION=1
export DATABASE_URL='postgresql://ledgerly_qa:ledgerly_qa@127.0.0.1:5432/ledgerly_qa'
export FIREBASE_PROJECT_ID=demo-ledgerly-qa
export GCLOUD_PROJECT=demo-ledgerly-qa
export FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099
export DEFAULT_CURRENCY=PHP
export WEB_ORIGIN=http://localhost:3000
# Disposable credentials satisfy the existing Admin SDK initialization checks.
# They are never committed, printed, or used against a live Firebase project.
export FIREBASE_CLIENT_EMAIL=qa@demo-ledgerly-qa.iam.gserviceaccount.com
FIREBASE_PRIVATE_KEY="$(openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 2>/dev/null)"
export FIREBASE_PRIVATE_KEY
mkdir -p reports/integration
pnpm --filter @expense-tracker/api prisma:deploy 2>&1 | tee reports/integration/migrations.log
# Invoke the command through the emulator CLI so its lifecycle is managed.
firebase emulators:exec --only auth --project demo-ledgerly-qa --config qa/integration/firebase.json "bash '$PWD/qa/integration/run-tests.sh'"
