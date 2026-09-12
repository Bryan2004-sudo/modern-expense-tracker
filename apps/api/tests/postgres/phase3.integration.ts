/** Reuse the tested dedicated-database guard, fixtures and cleanup. */
process.env.LEDGERLY_PHASE3_DB_CHECKS = 'true';
void import('./phase2.integration').catch(() => {
  console.error(
    'Phase 3 database runner could not load. Check dependencies and the dedicated test configuration; do not share credentials.',
  );
  process.exitCode = 1;
});
export {};
