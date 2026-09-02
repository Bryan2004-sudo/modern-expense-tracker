CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TYPE "AccountType" AS ENUM ('CASH', 'BANK', 'E_WALLET', 'CREDIT_CARD');
CREATE TYPE "CategoryType" AS ENUM ('INCOME', 'EXPENSE');
CREATE TYPE "CategorySource" AS ENUM ('DEFAULT', 'CUSTOM');
CREATE TYPE "TransactionType" AS ENUM ('INCOME', 'EXPENSE', 'TRANSFER');

CREATE TABLE "users" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "firebase_uid" VARCHAR(128) NOT NULL,
  "email" VARCHAR(320) NOT NULL,
  "display_name" VARCHAR(120),
  "photo_url" TEXT,
  "base_currency" CHAR(3) NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "accounts" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL,
  "name" VARCHAR(80) NOT NULL,
  "normalized_name" VARCHAR(80) NOT NULL,
  "type" "AccountType" NOT NULL,
  "opening_balance" DECIMAL(19,4) NOT NULL DEFAULT 0,
  "is_archived" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "accounts_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "categories" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL,
  "name" VARCHAR(60) NOT NULL,
  "normalized_name" VARCHAR(60) NOT NULL,
  "type" "CategoryType" NOT NULL,
  "source" "CategorySource" NOT NULL DEFAULT 'CUSTOM',
  "is_archived" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "categories_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "transactions" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL,
  "account_id" UUID NOT NULL,
  "destination_account_id" UUID,
  "category_id" UUID,
  "type" "TransactionType" NOT NULL,
  "amount" DECIMAL(19,4) NOT NULL,
  "occurred_on" DATE NOT NULL,
  "notes" VARCHAR(500),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "transactions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "transactions_amount_positive" CHECK ("amount" > 0),
  CONSTRAINT "transactions_shape_valid" CHECK (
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
  )
);

CREATE UNIQUE INDEX "users_firebase_uid_key" ON "users"("firebase_uid");
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");
CREATE UNIQUE INDEX "accounts_user_id_normalized_name_key" ON "accounts"("user_id", "normalized_name");
CREATE INDEX "accounts_user_id_is_archived_idx" ON "accounts"("user_id", "is_archived");
CREATE UNIQUE INDEX "categories_user_id_type_normalized_name_key" ON "categories"("user_id", "type", "normalized_name");
CREATE INDEX "categories_user_id_type_is_archived_idx" ON "categories"("user_id", "type", "is_archived");
CREATE INDEX "transactions_user_id_occurred_on_idx" ON "transactions"("user_id", "occurred_on");
CREATE INDEX "transactions_user_id_type_occurred_on_idx" ON "transactions"("user_id", "type", "occurred_on");
CREATE INDEX "transactions_user_id_account_id_occurred_on_idx" ON "transactions"("user_id", "account_id", "occurred_on");
CREATE INDEX "transactions_user_id_destination_account_id_occurred_on_idx" ON "transactions"("user_id", "destination_account_id", "occurred_on");
CREATE INDEX "transactions_user_id_category_id_occurred_on_idx" ON "transactions"("user_id", "category_id", "occurred_on");
CREATE INDEX "transactions_user_id_amount_idx" ON "transactions"("user_id", "amount");

ALTER TABLE "accounts"
  ADD CONSTRAINT "accounts_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "categories"
  ADD CONSTRAINT "categories_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "transactions"
  ADD CONSTRAINT "transactions_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "transactions"
  ADD CONSTRAINT "transactions_account_id_fkey"
  FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "transactions"
  ADD CONSTRAINT "transactions_destination_account_id_fkey"
  FOREIGN KEY ("destination_account_id") REFERENCES "accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "transactions"
  ADD CONSTRAINT "transactions_category_id_fkey"
  FOREIGN KEY ("category_id") REFERENCES "categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
