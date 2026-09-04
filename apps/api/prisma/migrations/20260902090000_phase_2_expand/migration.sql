-- Phase 2 expand migration
-- Adds new structures without making the newly introduced columns on populated
-- Phase 1 tables mandatory yet. The next migration backfills existing rows.

CREATE TYPE "RecurrenceFrequency" AS ENUM ('DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY');
CREATE TYPE "RecurringTransactionStatus" AS ENUM ('ACTIVE', 'PAUSED', 'COMPLETED');
CREATE TYPE "RecurringOccurrenceStatus" AS ENUM ('PENDING', 'PROCESSING', 'GENERATED', 'FAILED', 'SKIPPED');

ALTER TABLE "users"
  ADD COLUMN "time_zone" VARCHAR(64) NOT NULL DEFAULT 'UTC';

ALTER TABLE "accounts"
  ADD COLUMN "currency_code" CHAR(3);

ALTER TABLE "transactions"
  ADD COLUMN "currency_code" CHAR(3),
  ADD COLUMN "base_currency_code" CHAR(3),
  ADD COLUMN "exchange_rate_to_base" DECIMAL(24,12),
  ADD COLUMN "base_amount" DECIMAL(19,4),
  ADD COLUMN "exchange_rate_effective_on" DATE,
  ADD COLUMN "exchange_rate_provider" VARCHAR(40),
  ADD COLUMN "destination_amount" DECIMAL(19,4),
  ADD COLUMN "destination_currency_code" CHAR(3),
  ADD COLUMN "destination_exchange_rate_to_base" DECIMAL(24,12),
  ADD COLUMN "destination_base_amount" DECIMAL(19,4);

CREATE TABLE "budgets" (
  "id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "category_id" UUID NOT NULL,
  "month_start" DATE NOT NULL,
  "amount" DECIMAL(19,4) NOT NULL,
  "currency_code" CHAR(3) NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "budgets_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "recurring_transactions" (
  "id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "account_id" UUID NOT NULL,
  "destination_account_id" UUID,
  "category_id" UUID,
  "type" "TransactionType" NOT NULL,
  "amount" DECIMAL(19,4) NOT NULL,
  "notes" VARCHAR(500),
  "frequency" "RecurrenceFrequency" NOT NULL,
  "interval" INTEGER NOT NULL DEFAULT 1,
  "day_of_week" INTEGER,
  "day_of_month" INTEGER,
  "month_of_year" INTEGER,
  "start_on" DATE NOT NULL,
  "end_on" DATE,
  "next_run_at" TIMESTAMPTZ(3) NOT NULL,
  "time_zone" VARCHAR(64) NOT NULL,
  "status" "RecurringTransactionStatus" NOT NULL DEFAULT 'ACTIVE',
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "recurring_transactions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "recurring_transaction_occurrences" (
  "id" UUID NOT NULL,
  "recurring_transaction_id" UUID NOT NULL,
  "transaction_id" UUID,
  "scheduled_for" DATE NOT NULL,
  "status" "RecurringOccurrenceStatus" NOT NULL DEFAULT 'PENDING',
  "attempt_count" INTEGER NOT NULL DEFAULT 0,
  "failure_code" VARCHAR(80),
  "failure_message" VARCHAR(500),
  "processed_at" TIMESTAMPTZ(3),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "recurring_transaction_occurrences_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "savings_goals" (
  "id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "name" VARCHAR(100) NOT NULL,
  "normalized_name" VARCHAR(100) NOT NULL,
  "target_amount" DECIMAL(19,4) NOT NULL,
  "currency_code" CHAR(3) NOT NULL,
  "target_date" DATE,
  "is_archived" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "savings_goals_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "savings_goal_contributions" (
  "id" UUID NOT NULL,
  "savings_goal_id" UUID NOT NULL,
  "account_id" UUID,
  "transaction_id" UUID,
  "source_amount" DECIMAL(19,4) NOT NULL,
  "source_currency_code" CHAR(3) NOT NULL,
  "amount" DECIMAL(19,4) NOT NULL,
  "exchange_rate_to_goal" DECIMAL(24,12) NOT NULL,
  "exchange_rate_effective_on" DATE NOT NULL,
  "exchange_rate_provider" VARCHAR(40) NOT NULL,
  "contributed_on" DATE NOT NULL,
  "notes" VARCHAR(500),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "savings_goal_contributions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "exchange_rates" (
  "id" UUID NOT NULL,
  "base_currency_code" CHAR(3) NOT NULL,
  "quote_currency_code" CHAR(3) NOT NULL,
  "rate" DECIMAL(24,12) NOT NULL,
  "effective_date" DATE NOT NULL,
  "provider" VARCHAR(40) NOT NULL,
  "fetched_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "exchange_rates_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "accounts_user_id_currency_code_idx"
  ON "accounts"("user_id", "currency_code");

CREATE INDEX "transactions_user_id_base_amount_idx"
  ON "transactions"("user_id", "base_amount");

CREATE UNIQUE INDEX "budgets_user_id_category_id_month_start_key"
  ON "budgets"("user_id", "category_id", "month_start");
CREATE INDEX "budgets_user_id_month_start_idx"
  ON "budgets"("user_id", "month_start");

CREATE INDEX "recurring_transactions_status_next_run_at_idx"
  ON "recurring_transactions"("status", "next_run_at");
CREATE INDEX "recurring_transactions_user_id_status_idx"
  ON "recurring_transactions"("user_id", "status");

CREATE UNIQUE INDEX "recurring_transaction_occurrences_transaction_id_key"
  ON "recurring_transaction_occurrences"("transaction_id");
CREATE UNIQUE INDEX "recurring_transaction_occurrences_recurring_transaction_id_scheduled_for_key"
  ON "recurring_transaction_occurrences"("recurring_transaction_id", "scheduled_for");
CREATE INDEX "recurring_transaction_occurrences_status_scheduled_for_idx"
  ON "recurring_transaction_occurrences"("status", "scheduled_for");

CREATE UNIQUE INDEX "savings_goals_user_id_normalized_name_key"
  ON "savings_goals"("user_id", "normalized_name");
CREATE INDEX "savings_goals_user_id_is_archived_idx"
  ON "savings_goals"("user_id", "is_archived");

CREATE UNIQUE INDEX "savings_goal_contributions_transaction_id_key"
  ON "savings_goal_contributions"("transaction_id");
CREATE INDEX "savings_goal_contributions_savings_goal_id_contributed_on_idx"
  ON "savings_goal_contributions"("savings_goal_id", "contributed_on");

CREATE UNIQUE INDEX "exchange_rates_pair_date_provider_key"
  ON "exchange_rates"("base_currency_code", "quote_currency_code", "effective_date", "provider");
CREATE INDEX "exchange_rates_pair_date_idx"
  ON "exchange_rates"("base_currency_code", "quote_currency_code", "effective_date");

ALTER TABLE "budgets"
  ADD CONSTRAINT "budgets_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "budgets"
  ADD CONSTRAINT "budgets_category_id_fkey"
  FOREIGN KEY ("category_id") REFERENCES "categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "recurring_transactions"
  ADD CONSTRAINT "recurring_transactions_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "recurring_transactions"
  ADD CONSTRAINT "recurring_transactions_account_id_fkey"
  FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "recurring_transactions"
  ADD CONSTRAINT "recurring_transactions_destination_account_id_fkey"
  FOREIGN KEY ("destination_account_id") REFERENCES "accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "recurring_transactions"
  ADD CONSTRAINT "recurring_transactions_category_id_fkey"
  FOREIGN KEY ("category_id") REFERENCES "categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "recurring_transaction_occurrences"
  ADD CONSTRAINT "recurring_transaction_occurrences_recurring_transaction_id_fkey"
  FOREIGN KEY ("recurring_transaction_id") REFERENCES "recurring_transactions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "recurring_transaction_occurrences"
  ADD CONSTRAINT "recurring_transaction_occurrences_transaction_id_fkey"
  FOREIGN KEY ("transaction_id") REFERENCES "transactions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "savings_goals"
  ADD CONSTRAINT "savings_goals_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "savings_goal_contributions"
  ADD CONSTRAINT "savings_goal_contributions_savings_goal_id_fkey"
  FOREIGN KEY ("savings_goal_id") REFERENCES "savings_goals"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "savings_goal_contributions"
  ADD CONSTRAINT "savings_goal_contributions_account_id_fkey"
  FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "savings_goal_contributions"
  ADD CONSTRAINT "savings_goal_contributions_transaction_id_fkey"
  FOREIGN KEY ("transaction_id") REFERENCES "transactions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
