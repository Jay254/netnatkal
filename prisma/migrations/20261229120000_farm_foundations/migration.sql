-- Staff keep their accounts: the table is renamed, not replaced.
ALTER TABLE "users" RENAME TO "staff";
ALTER TABLE "staff" RENAME CONSTRAINT "users_pkey" TO "staff_pkey";
ALTER INDEX "users_email_key" RENAME TO "staff_email_key";
ALTER INDEX "users_phone_key" RENAME TO "staff_phone_key";
ALTER TABLE "staff" ALTER COLUMN "email" DROP NOT NULL,
  ADD COLUMN "must_change_password" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "demo" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "password_resets" RENAME COLUMN "user_id" TO "staff_id";
ALTER TABLE "password_resets" RENAME CONSTRAINT "password_resets_user_id_fkey" TO "password_resets_staff_id_fkey";
ALTER INDEX "password_resets_user_id_created_at_idx" RENAME TO "password_resets_staff_id_created_at_idx";
ALTER TABLE "audit_events" RENAME COLUMN "user_id" TO "staff_id";

-- CreateEnum
CREATE TYPE "CustomerType" AS ENUM ('individual', 'shop', 'hotel', 'reseller');

-- CreateEnum
CREATE TYPE "PlaceKind" AS ENUM ('cage_row', 'floor_pen');

-- CreateEnum
CREATE TYPE "Side" AS ENUM ('left', 'right');

-- CreateEnum
CREATE TYPE "FlockEventType" AS ENUM ('count', 'arrival', 'move', 'death', 'cull', 'status');

-- CreateEnum
CREATE TYPE "Laying" AS ENUM ('not_laying', 'laying', 'stopped');

-- CreateEnum
CREATE TYPE "CountingModeKind" AS ENUM ('whole_farm', 'per_group');

-- AlterTable
ALTER TABLE "audit_events" ADD COLUMN     "customer_id" TEXT,
ADD COLUMN     "details" JSONB,
ADD COLUMN     "entity" TEXT,
ADD COLUMN     "entity_id" TEXT;

-- CreateTable
CREATE TABLE "staff_sessions" (
    "id" TEXT NOT NULL,
    "staff_id" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "staff_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "customers" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT,
    "type" "CustomerType" NOT NULL DEFAULT 'individual',
    "demo" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "customers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "customer_accounts" (
    "id" TEXT NOT NULL,
    "customer_id" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "pin_hash" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "privacy_accepted_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "customer_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "customer_sessions" (
    "id" TEXT NOT NULL,
    "account_id" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "customer_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "flock_groups" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "note" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "demo" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "flock_groups_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "places" (
    "id" TEXT NOT NULL,
    "kind" "PlaceKind" NOT NULL,
    "house" TEXT NOT NULL,
    "side" "Side",
    "row" INTEGER,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "demo" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "places_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "flock_events" (
    "id" TEXT NOT NULL,
    "group_id" TEXT NOT NULL,
    "type" "FlockEventType" NOT NULL,
    "place_id" TEXT NOT NULL,
    "to_place_id" TEXT,
    "birds" INTEGER,
    "provisional" BOOLEAN NOT NULL DEFAULT false,
    "laying" "Laying",
    "note" TEXT,
    "demo" BOOLEAN NOT NULL DEFAULT false,
    "happened_at" TIMESTAMP(3) NOT NULL,
    "entered_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "entered_by_id" TEXT,
    "voided_at" TIMESTAMP(3),
    "voided_by_id" TEXT,
    "void_reason" TEXT,

    CONSTRAINT "flock_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "prices" (
    "id" TEXT NOT NULL,
    "per_crate" INTEGER NOT NULL,
    "per_loose_egg" INTEGER NOT NULL,
    "effective_from" TIMESTAMP(3) NOT NULL,
    "set_by_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "prices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "counting_modes" (
    "id" TEXT NOT NULL,
    "mode" "CountingModeKind" NOT NULL,
    "from_date" DATE NOT NULL,
    "set_by_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "counting_modes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "business_details" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "name" TEXT NOT NULL,
    "phone" TEXT,
    "location" TEXT,
    "kra_pin" TEXT,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "business_details_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "staff_sessions_staff_id_idx" ON "staff_sessions"("staff_id");

-- CreateIndex
CREATE INDEX "customers_phone_idx" ON "customers"("phone");

-- CreateIndex
CREATE UNIQUE INDEX "customer_accounts_customer_id_key" ON "customer_accounts"("customer_id");

-- CreateIndex
CREATE UNIQUE INDEX "customer_accounts_phone_key" ON "customer_accounts"("phone");

-- CreateIndex
CREATE INDEX "customer_sessions_account_id_idx" ON "customer_sessions"("account_id");

-- CreateIndex
CREATE UNIQUE INDEX "flock_groups_name_key" ON "flock_groups"("name");

-- CreateIndex
CREATE INDEX "places_house_idx" ON "places"("house");

-- CreateIndex
CREATE INDEX "flock_events_group_id_happened_at_idx" ON "flock_events"("group_id", "happened_at");

-- CreateIndex
CREATE INDEX "prices_effective_from_idx" ON "prices"("effective_from");

-- CreateIndex
CREATE UNIQUE INDEX "counting_modes_from_date_key" ON "counting_modes"("from_date");

-- CreateIndex
CREATE INDEX "audit_events_entity_entity_id_idx" ON "audit_events"("entity", "entity_id");

-- AddForeignKey
ALTER TABLE "staff_sessions" ADD CONSTRAINT "staff_sessions_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "staff"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_accounts" ADD CONSTRAINT "customer_accounts_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_sessions" ADD CONSTRAINT "customer_sessions_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "customer_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "flock_events" ADD CONSTRAINT "flock_events_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "flock_groups"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "flock_events" ADD CONSTRAINT "flock_events_place_id_fkey" FOREIGN KEY ("place_id") REFERENCES "places"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "flock_events" ADD CONSTRAINT "flock_events_to_place_id_fkey" FOREIGN KEY ("to_place_id") REFERENCES "places"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "flock_events" ADD CONSTRAINT "flock_events_entered_by_id_fkey" FOREIGN KEY ("entered_by_id") REFERENCES "staff"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "flock_events" ADD CONSTRAINT "flock_events_voided_by_id_fkey" FOREIGN KEY ("voided_by_id") REFERENCES "staff"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prices" ADD CONSTRAINT "prices_set_by_id_fkey" FOREIGN KEY ("set_by_id") REFERENCES "staff"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "counting_modes" ADD CONSTRAINT "counting_modes_set_by_id_fkey" FOREIGN KEY ("set_by_id") REFERENCES "staff"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Rules Prisma can't express
ALTER TABLE "staff" ADD CONSTRAINT "staff_can_sign_in" CHECK ("email" IS NOT NULL OR "phone" IS NOT NULL);
ALTER TABLE "prices" ADD CONSTRAINT "prices_positive" CHECK ("per_crate" > 0 AND "per_loose_egg" > 0);
ALTER TABLE "business_details" ADD CONSTRAINT "business_details_one_row" CHECK ("id" = 1);
ALTER TABLE "flock_events" ADD CONSTRAINT "flock_events_shape" CHECK (
  ("type" = 'status' AND "laying" IS NOT NULL AND "birds" IS NULL)
  OR ("type" = 'count' AND "birds" >= 0)
  OR ("type" IN ('arrival', 'move', 'death', 'cull') AND "birds" > 0)
);
ALTER TABLE "flock_events" ADD CONSTRAINT "flock_events_move" CHECK (
  ("type" = 'move') = ("to_place_id" IS NOT NULL) AND "place_id" IS DISTINCT FROM "to_place_id"
);

INSERT INTO "business_details" ("id", "name", "location", "updated_at")
VALUES (1, 'Natnate Limited', 'Chematich, near Kitale, Trans-Nzoia County', CURRENT_TIMESTAMP);
