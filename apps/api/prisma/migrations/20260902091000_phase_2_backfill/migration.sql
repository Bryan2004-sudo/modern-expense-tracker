-- Phase 2 data backfill
-- Phase 1 had one implicit currency per user. Existing rows can therefore use
-- the user's base currency with an identity exchange rate without changing any
-- historical amount or dashboard total.

DO $$
DECLARE
  account_count_before BIGINT;
  transaction_count_before BIGINT;
  income_before NUMERIC(38,4);
  expense_before NUMERIC(38,4);
  income_after NUMERIC(38,4);
  expense_after NUMERIC(38,4);
BEGIN
  SELECT COUNT(*) INTO account_count_before FROM "accounts";
  SELECT COUNT(*) INTO transaction_count_before FROM "transactions";

  SELECT COALESCE(SUM("amount"), 0)
    INTO income_before
    FROM "transactions"
    WHERE "type" = 'INCOME'::"TransactionType";

  SELECT COALESCE(SUM("amount"), 0)
    INTO expense_before
    FROM "transactions"
    WHERE "type" = 'EXPENSE'::"TransactionType";

  UPDATE "users"
  SET
    "base_currency" = UPPER(BTRIM("base_currency")),
    "time_zone" = COALESCE(NULLIF(BTRIM("time_zone"), ''), 'UTC');

  IF EXISTS (
    SELECT 1
    FROM "users"
    WHERE BTRIM("base_currency") !~ '^[A-Z]{3}$'
      OR LENGTH(BTRIM("time_zone")) = 0
  ) THEN
    RAISE EXCEPTION 'Phase 2 user currency or time-zone backfill is invalid.';
  END IF;

  UPDATE "accounts" AS account
  SET "currency_code" = UPPER(BTRIM("user"."base_currency"))
  FROM "users" AS "user"
  WHERE account."user_id" = "user"."id";

  UPDATE "transactions" AS t
  SET
    "currency_code" = UPPER(BTRIM("user"."base_currency")),
    "base_currency_code" = UPPER(BTRIM("user"."base_currency")),
    "exchange_rate_to_base" = 1.000000000000,
    "base_amount" = t."amount",
    "exchange_rate_effective_on" = t."occurred_on",
    "exchange_rate_provider" = 'IDENTITY',
    "destination_amount" = CASE
      WHEN t."type" = 'TRANSFER'::"TransactionType" THEN t."amount"
      ELSE NULL
    END,
    "destination_currency_code" = CASE
      WHEN t."type" = 'TRANSFER'::"TransactionType"
        THEN UPPER(BTRIM("user"."base_currency"))
      ELSE NULL
    END,
    "destination_exchange_rate_to_base" = CASE
      WHEN t."type" = 'TRANSFER'::"TransactionType" THEN 1.000000000000
      ELSE NULL
    END,
    "destination_base_amount" = CASE
      WHEN t."type" = 'TRANSFER'::"TransactionType" THEN t."amount"
      ELSE NULL
    END
  FROM "users" AS "user"
  WHERE t."user_id" = "user"."id";

  IF (SELECT COUNT(*) FROM "accounts") <> account_count_before THEN
    RAISE EXCEPTION 'Phase 2 backfill changed the number of account rows.';
  END IF;

  IF (SELECT COUNT(*) FROM "transactions") <> transaction_count_before THEN
    RAISE EXCEPTION 'Phase 2 backfill changed the number of transaction rows.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM "accounts"
    WHERE "currency_code" IS NULL
      OR BTRIM("currency_code") !~ '^[A-Z]{3}$'
  ) THEN
    RAISE EXCEPTION 'Phase 2 account currency backfill is incomplete or invalid.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM "transactions"
    WHERE "currency_code" IS NULL
      OR "base_currency_code" IS NULL
      OR "exchange_rate_to_base" IS NULL
      OR "base_amount" IS NULL
      OR "exchange_rate_effective_on" IS NULL
      OR "exchange_rate_provider" IS NULL
  ) THEN
    RAISE EXCEPTION 'Phase 2 transaction currency backfill is incomplete.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM "transactions"
    WHERE "exchange_rate_provider" = 'IDENTITY'
      AND (
        BTRIM("currency_code") <> BTRIM("base_currency_code")
        OR "exchange_rate_to_base" <> 1
        OR "base_amount" <> "amount"
      )
  ) THEN
    RAISE EXCEPTION 'An identity transaction snapshot does not preserve the Phase 1 amount.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM "transactions"
    WHERE "type" = 'TRANSFER'::"TransactionType"
      AND (
        "destination_amount" IS NULL
        OR "destination_currency_code" IS NULL
        OR "destination_exchange_rate_to_base" IS NULL
        OR "destination_base_amount" IS NULL
      )
  ) THEN
    RAISE EXCEPTION 'Phase 2 transfer destination backfill is incomplete.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM "transactions"
    WHERE "type" <> 'TRANSFER'::"TransactionType"
      AND (
        "destination_amount" IS NOT NULL
        OR "destination_currency_code" IS NOT NULL
        OR "destination_exchange_rate_to_base" IS NOT NULL
        OR "destination_base_amount" IS NOT NULL
      )
  ) THEN
    RAISE EXCEPTION 'A non-transfer transaction has destination currency data.';
  END IF;

  SELECT COALESCE(SUM("base_amount"), 0)
    INTO income_after
    FROM "transactions"
    WHERE "type" = 'INCOME'::"TransactionType";

  SELECT COALESCE(SUM("base_amount"), 0)
    INTO expense_after
    FROM "transactions"
    WHERE "type" = 'EXPENSE'::"TransactionType";

  IF income_after <> income_before OR expense_after <> expense_before THEN
    RAISE EXCEPTION 'Phase 1 income or expense totals changed during the Phase 2 backfill.';
  END IF;
END $$;
