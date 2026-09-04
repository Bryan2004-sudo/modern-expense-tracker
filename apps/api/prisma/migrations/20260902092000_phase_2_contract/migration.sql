-- Phase 2 contract migration
-- Tightens the columns after the data backfill and adds database-level checks
-- for the rules that do not depend on cross-record ownership lookups.

ALTER TABLE "accounts"
  ALTER COLUMN "currency_code" SET NOT NULL;

ALTER TABLE "transactions"
  ALTER COLUMN "currency_code" SET NOT NULL,
  ALTER COLUMN "base_currency_code" SET NOT NULL,
  ALTER COLUMN "exchange_rate_to_base" SET NOT NULL,
  ALTER COLUMN "base_amount" SET NOT NULL,
  ALTER COLUMN "exchange_rate_effective_on" SET NOT NULL,
  ALTER COLUMN "exchange_rate_provider" SET NOT NULL;

ALTER TABLE "users"
  ADD CONSTRAINT "users_base_currency_format"
  CHECK (BTRIM("base_currency") ~ '^[A-Z]{3}$'),
  ADD CONSTRAINT "users_time_zone_not_blank"
  CHECK (LENGTH(BTRIM("time_zone")) > 0);

ALTER TABLE "accounts"
  ADD CONSTRAINT "accounts_currency_code_format"
  CHECK (BTRIM("currency_code") ~ '^[A-Z]{3}$');

ALTER TABLE "transactions"
  ADD CONSTRAINT "transactions_currency_snapshot_valid"
  CHECK (
    BTRIM("currency_code") ~ '^[A-Z]{3}$'
    AND BTRIM("base_currency_code") ~ '^[A-Z]{3}$'
    AND "exchange_rate_to_base" > 0
    AND "base_amount" > 0
    AND LENGTH(BTRIM("exchange_rate_provider")) > 0
    AND (
      (
        "type" = 'TRANSFER'::"TransactionType"
        AND "destination_amount" IS NOT NULL
        AND "destination_amount" > 0
        AND "destination_currency_code" IS NOT NULL
        AND BTRIM("destination_currency_code") ~ '^[A-Z]{3}$'
        AND "destination_exchange_rate_to_base" IS NOT NULL
        AND "destination_exchange_rate_to_base" > 0
        AND "destination_base_amount" IS NOT NULL
        AND "destination_base_amount" > 0
      )
      OR
      (
        "type" IN ('INCOME'::"TransactionType", 'EXPENSE'::"TransactionType")
        AND "destination_amount" IS NULL
        AND "destination_currency_code" IS NULL
        AND "destination_exchange_rate_to_base" IS NULL
        AND "destination_base_amount" IS NULL
      )
    )
  );

ALTER TABLE "budgets"
  ADD CONSTRAINT "budgets_amount_positive"
  CHECK ("amount" > 0),
  ADD CONSTRAINT "budgets_currency_code_format"
  CHECK (BTRIM("currency_code") ~ '^[A-Z]{3}$'),
  ADD CONSTRAINT "budgets_month_start_is_first_day"
  CHECK ("month_start" = DATE_TRUNC('month', "month_start")::DATE);

ALTER TABLE "recurring_transactions"
  ADD CONSTRAINT "recurring_transactions_amount_positive"
  CHECK ("amount" > 0),
  ADD CONSTRAINT "recurring_transactions_interval_positive"
  CHECK ("interval" >= 1),
  ADD CONSTRAINT "recurring_transactions_end_date_valid"
  CHECK ("end_on" IS NULL OR "end_on" >= "start_on"),
  ADD CONSTRAINT "recurring_transactions_time_zone_not_blank"
  CHECK (LENGTH(BTRIM("time_zone")) > 0),
  ADD CONSTRAINT "recurring_transactions_shape_valid"
  CHECK (
    (
      "type" IN ('INCOME'::"TransactionType", 'EXPENSE'::"TransactionType")
      AND "category_id" IS NOT NULL
      AND "destination_account_id" IS NULL
    )
    OR
    (
      "type" = 'TRANSFER'::"TransactionType"
      AND "category_id" IS NULL
      AND "destination_account_id" IS NOT NULL
      AND "destination_account_id" <> "account_id"
    )
  ),
  ADD CONSTRAINT "recurring_transactions_schedule_valid"
  CHECK (
    (
      "frequency" = 'DAILY'::"RecurrenceFrequency"
      AND "day_of_week" IS NULL
      AND "day_of_month" IS NULL
      AND "month_of_year" IS NULL
    )
    OR
    (
      "frequency" = 'WEEKLY'::"RecurrenceFrequency"
      AND "day_of_week" BETWEEN 1 AND 7
      AND "day_of_month" IS NULL
      AND "month_of_year" IS NULL
    )
    OR
    (
      "frequency" = 'MONTHLY'::"RecurrenceFrequency"
      AND "day_of_week" IS NULL
      AND "day_of_month" BETWEEN 1 AND 31
      AND "month_of_year" IS NULL
    )
    OR
    (
      "frequency" = 'YEARLY'::"RecurrenceFrequency"
      AND "day_of_week" IS NULL
      AND "day_of_month" BETWEEN 1 AND 31
      AND "month_of_year" BETWEEN 1 AND 12
    )
  );

ALTER TABLE "recurring_transaction_occurrences"
  ADD CONSTRAINT "recurring_occurrences_attempt_count_non_negative"
  CHECK ("attempt_count" >= 0);

ALTER TABLE "savings_goals"
  ADD CONSTRAINT "savings_goals_target_amount_positive"
  CHECK ("target_amount" > 0),
  ADD CONSTRAINT "savings_goals_currency_code_format"
  CHECK (BTRIM("currency_code") ~ '^[A-Z]{3}$');

ALTER TABLE "savings_goal_contributions"
  ADD CONSTRAINT "savings_goal_contributions_amounts_positive"
  CHECK (
    "source_amount" > 0
    AND "amount" > 0
    AND "exchange_rate_to_goal" > 0
  ),
  ADD CONSTRAINT "savings_goal_contributions_currency_code_format"
  CHECK (BTRIM("source_currency_code") ~ '^[A-Z]{3}$'),
  ADD CONSTRAINT "savings_goal_contributions_provider_not_blank"
  CHECK (LENGTH(BTRIM("exchange_rate_provider")) > 0);

ALTER TABLE "exchange_rates"
  ADD CONSTRAINT "exchange_rates_rate_positive"
  CHECK ("rate" > 0),
  ADD CONSTRAINT "exchange_rates_currency_codes_format"
  CHECK (
    BTRIM("base_currency_code") ~ '^[A-Z]{3}$'
    AND BTRIM("quote_currency_code") ~ '^[A-Z]{3}$'
  ),
  ADD CONSTRAINT "exchange_rates_pair_is_not_identity"
  CHECK (BTRIM("base_currency_code") <> BTRIM("quote_currency_code")),
  ADD CONSTRAINT "exchange_rates_provider_not_blank"
  CHECK (LENGTH(BTRIM("provider")) > 0);
