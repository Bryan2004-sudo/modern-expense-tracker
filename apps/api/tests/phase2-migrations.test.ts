import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

function migration(name: string): string {
  return readFileSync(resolve(__dirname, '../prisma/migrations', name, 'migration.sql'), 'utf8');
}

describe('Phase 2 migration plan', () => {
  const expand = migration('20260902090000_phase_2_expand');
  const backfill = migration('20260902091000_phase_2_backfill');
  const contract = migration('20260902092000_phase_2_contract');

  it('expands populated Phase 1 tables with nullable currency columns', () => {
    expect(expand).toContain('ADD COLUMN "currency_code" CHAR(3);');
    expect(expand).toContain('ADD COLUMN "base_amount" DECIMAL(19,4)');
    expect(expand).toContain('CREATE TABLE "budgets"');
    expect(expand).toContain('CREATE TABLE "recurring_transaction_occurrences"');
    expect(expand).toContain('CREATE TABLE "savings_goals"');
    expect(expand).toContain('CREATE TABLE "exchange_rates"');
    expect(expand).toContain('CREATE UNIQUE INDEX "exchange_rates_pair_date_provider_key"');
    expect(expand).toContain('CREATE INDEX "exchange_rates_pair_date_idx"');
  });

  it('backfills Phase 1 records with identity snapshots and verifies totals', () => {
    expect(backfill).toContain('"base_currency" = UPPER(BTRIM("base_currency"))');
    expect(backfill).toContain('"exchange_rate_provider" = \'IDENTITY\'');
    expect(backfill).toContain('"base_amount" = t."amount"');
    expect(backfill).toContain('Phase 1 income or expense totals changed');
    expect(backfill).toContain('Phase 2 transfer destination backfill is incomplete');
  });

  it('contracts the schema only after the backfill migration', () => {
    expect(contract).toContain('ALTER COLUMN "currency_code" SET NOT NULL');
    expect(contract).toContain('transactions_currency_snapshot_valid');
    expect(contract).toContain('recurring_transactions_schedule_valid');
    expect(contract).toContain('budgets_month_start_is_first_day');
  });
});
