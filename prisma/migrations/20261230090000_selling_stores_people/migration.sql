-- CreateEnum
CREATE TYPE "SaleChannel" AS ENUM ('counter', 'online');

-- CreateEnum
CREATE TYPE "SaleStatus" AS ENUM ('awaiting_payment', 'paid', 'ready', 'collected', 'cancelled', 'voided');

-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('cash', 'mpesa');

-- CreateEnum
CREATE TYPE "PaidFrom" AS ENUM ('cash', 'mpesa', 'bank');

-- CreateEnum
CREATE TYPE "ItemKind" AS ENUM ('feed', 'medicine', 'packaging', 'other');

-- CreateEnum
CREATE TYPE "ItemMovementType" AS ENUM ('received', 'used', 'wasted', 'count');

-- CreateEnum
CREATE TYPE "PurchaseStatus" AS ENUM ('ordered', 'received', 'cancelled');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "EggMovementType" ADD VALUE 'sold';
ALTER TYPE "EggMovementType" ADD VALUE 'returned';

-- AlterTable
ALTER TABLE "business_details" ADD COLUMN     "till" TEXT;

-- AlterTable
ALTER TABLE "egg_movements" ADD COLUMN     "sale_id" TEXT;

-- CreateTable
CREATE TABLE "sales" (
    "id" TEXT NOT NULL,
    "number" INTEGER,
    "channel" "SaleChannel" NOT NULL,
    "status" "SaleStatus" NOT NULL,
    "customer_id" TEXT,
    "customer_name" TEXT NOT NULL,
    "customer_phone" TEXT,
    "eggs" INTEGER NOT NULL,
    "per_crate" INTEGER NOT NULL,
    "per_loose_egg" INTEGER NOT NULL,
    "discount" INTEGER NOT NULL DEFAULT 0,
    "discount_reason" TEXT,
    "total" INTEGER NOT NULL,
    "note" TEXT,
    "override_reason" TEXT,
    "reserved_until" TIMESTAMP(3),
    "claimed_code" TEXT,
    "claimed_at" TIMESTAMP(3),
    "demo" BOOLEAN NOT NULL DEFAULT false,
    "happened_at" TIMESTAMP(3) NOT NULL,
    "entered_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "entered_by_id" TEXT,
    "paid_at" TIMESTAMP(3),
    "ready_at" TIMESTAMP(3),
    "collected_at" TIMESTAMP(3),
    "handed_over_by_id" TEXT,
    "ended_at" TIMESTAMP(3),
    "end_reason" TEXT,
    "ended_by_id" TEXT,

    CONSTRAINT "sales_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payments" (
    "id" TEXT NOT NULL,
    "sale_id" TEXT NOT NULL,
    "method" "PaymentMethod" NOT NULL,
    "amount" INTEGER NOT NULL,
    "code" TEXT,
    "live_code" TEXT,
    "received_at" TIMESTAMP(3) NOT NULL,
    "entered_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "entered_by_id" TEXT,
    "verified_at" TIMESTAMP(3),
    "verified_by_id" TEXT,
    "refunded_at" TIMESTAMP(3),

    CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "number_series" (
    "id" TEXT NOT NULL,
    "next" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "number_series_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "suppliers" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT,
    "supplies" TEXT,
    "note" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "demo" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "suppliers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "expenses" (
    "id" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "category" TEXT NOT NULL,
    "what" TEXT NOT NULL,
    "paid_from" "PaidFrom" NOT NULL,
    "supplier_id" TEXT,
    "purchase_id" TEXT,
    "demo" BOOLEAN NOT NULL DEFAULT false,
    "happened_at" TIMESTAMP(3) NOT NULL,
    "entered_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "entered_by_id" TEXT,
    "voided_at" TIMESTAMP(3),
    "voided_by_id" TEXT,
    "void_reason" TEXT,

    CONSTRAINT "expenses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cash_closes" (
    "id" TEXT NOT NULL,
    "closed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "opening" INTEGER NOT NULL,
    "cash_in" INTEGER NOT NULL,
    "refunds" INTEGER NOT NULL,
    "spent" INTEGER NOT NULL,
    "counted" INTEGER NOT NULL,
    "taken_out" INTEGER NOT NULL,
    "note" TEXT,
    "closed_by_id" TEXT,

    CONSTRAINT "cash_closes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "items" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" "ItemKind" NOT NULL,
    "unit" TEXT NOT NULL,
    "low_at" INTEGER,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "demo" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "item_movements" (
    "id" TEXT NOT NULL,
    "item_id" TEXT NOT NULL,
    "type" "ItemMovementType" NOT NULL,
    "quantity" INTEGER,
    "counted" INTEGER,
    "group_id" TEXT,
    "purchase_id" TEXT,
    "note" TEXT,
    "demo" BOOLEAN NOT NULL DEFAULT false,
    "happened_at" TIMESTAMP(3) NOT NULL,
    "entered_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "entered_by_id" TEXT,
    "voided_at" TIMESTAMP(3),
    "voided_by_id" TEXT,
    "void_reason" TEXT,

    CONSTRAINT "item_movements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "purchases" (
    "id" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "supplier_id" TEXT NOT NULL,
    "status" "PurchaseStatus" NOT NULL DEFAULT 'ordered',
    "total" INTEGER NOT NULL,
    "bill_number" TEXT,
    "note" TEXT,
    "demo" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "received_at" TIMESTAMP(3),
    "end_reason" TEXT,
    "entered_by_id" TEXT,

    CONSTRAINT "purchases_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "purchase_lines" (
    "id" TEXT NOT NULL,
    "purchase_id" TEXT NOT NULL,
    "item_id" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "received" INTEGER,
    "cost" INTEGER NOT NULL,

    CONSTRAINT "purchase_lines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance" (
    "id" TEXT NOT NULL,
    "staff_id" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "in_at" TIMESTAMP(3) NOT NULL,
    "out_at" TIMESTAMP(3),
    "changed_by_id" TEXT,
    "reason" TEXT,

    CONSTRAINT "attendance_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "sales_number_key" ON "sales"("number");

-- CreateIndex
CREATE INDEX "sales_status_idx" ON "sales"("status");

-- CreateIndex
CREATE INDEX "sales_paid_at_idx" ON "sales"("paid_at");

-- CreateIndex
CREATE INDEX "sales_customer_id_entered_at_idx" ON "sales"("customer_id", "entered_at");

-- CreateIndex
CREATE UNIQUE INDEX "payments_live_code_key" ON "payments"("live_code");

-- CreateIndex
CREATE INDEX "payments_sale_id_idx" ON "payments"("sale_id");

-- CreateIndex
CREATE INDEX "payments_received_at_idx" ON "payments"("received_at");

-- CreateIndex
CREATE INDEX "payments_refunded_at_idx" ON "payments"("refunded_at");

-- CreateIndex
CREATE INDEX "expenses_happened_at_idx" ON "expenses"("happened_at");

-- CreateIndex
CREATE INDEX "expenses_purchase_id_idx" ON "expenses"("purchase_id");

-- CreateIndex
CREATE INDEX "cash_closes_closed_at_idx" ON "cash_closes"("closed_at");

-- CreateIndex
CREATE UNIQUE INDEX "items_name_key" ON "items"("name");

-- CreateIndex
CREATE INDEX "item_movements_item_id_happened_at_idx" ON "item_movements"("item_id", "happened_at");

-- CreateIndex
CREATE UNIQUE INDEX "purchases_number_key" ON "purchases"("number");

-- CreateIndex
CREATE INDEX "purchases_status_idx" ON "purchases"("status");

-- CreateIndex
CREATE UNIQUE INDEX "purchase_lines_purchase_id_item_id_key" ON "purchase_lines"("purchase_id", "item_id");

-- CreateIndex
CREATE INDEX "attendance_day_idx" ON "attendance"("day");

-- CreateIndex
CREATE UNIQUE INDEX "attendance_staff_id_day_key" ON "attendance"("staff_id", "day");

-- CreateIndex
CREATE INDEX "egg_movements_sale_id_idx" ON "egg_movements"("sale_id");

-- AddForeignKey
ALTER TABLE "egg_movements" ADD CONSTRAINT "egg_movements_sale_id_fkey" FOREIGN KEY ("sale_id") REFERENCES "sales"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sales" ADD CONSTRAINT "sales_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sales" ADD CONSTRAINT "sales_entered_by_id_fkey" FOREIGN KEY ("entered_by_id") REFERENCES "staff"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sales" ADD CONSTRAINT "sales_handed_over_by_id_fkey" FOREIGN KEY ("handed_over_by_id") REFERENCES "staff"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sales" ADD CONSTRAINT "sales_ended_by_id_fkey" FOREIGN KEY ("ended_by_id") REFERENCES "staff"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_sale_id_fkey" FOREIGN KEY ("sale_id") REFERENCES "sales"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_entered_by_id_fkey" FOREIGN KEY ("entered_by_id") REFERENCES "staff"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_verified_by_id_fkey" FOREIGN KEY ("verified_by_id") REFERENCES "staff"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_supplier_id_fkey" FOREIGN KEY ("supplier_id") REFERENCES "suppliers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_purchase_id_fkey" FOREIGN KEY ("purchase_id") REFERENCES "purchases"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_entered_by_id_fkey" FOREIGN KEY ("entered_by_id") REFERENCES "staff"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_voided_by_id_fkey" FOREIGN KEY ("voided_by_id") REFERENCES "staff"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cash_closes" ADD CONSTRAINT "cash_closes_closed_by_id_fkey" FOREIGN KEY ("closed_by_id") REFERENCES "staff"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "item_movements" ADD CONSTRAINT "item_movements_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "item_movements" ADD CONSTRAINT "item_movements_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "flock_groups"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "item_movements" ADD CONSTRAINT "item_movements_purchase_id_fkey" FOREIGN KEY ("purchase_id") REFERENCES "purchases"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "item_movements" ADD CONSTRAINT "item_movements_entered_by_id_fkey" FOREIGN KEY ("entered_by_id") REFERENCES "staff"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "item_movements" ADD CONSTRAINT "item_movements_voided_by_id_fkey" FOREIGN KEY ("voided_by_id") REFERENCES "staff"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchases" ADD CONSTRAINT "purchases_supplier_id_fkey" FOREIGN KEY ("supplier_id") REFERENCES "suppliers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchases" ADD CONSTRAINT "purchases_entered_by_id_fkey" FOREIGN KEY ("entered_by_id") REFERENCES "staff"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_lines" ADD CONSTRAINT "purchase_lines_purchase_id_fkey" FOREIGN KEY ("purchase_id") REFERENCES "purchases"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_lines" ADD CONSTRAINT "purchase_lines_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance" ADD CONSTRAINT "attendance_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "staff"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance" ADD CONSTRAINT "attendance_changed_by_id_fkey" FOREIGN KEY ("changed_by_id") REFERENCES "staff"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Rules the database keeps whatever the code does
ALTER TABLE "sales" ADD CONSTRAINT "sales_amounts" CHECK ("eggs" > 0 AND "total" > 0 AND "discount" >= 0);
ALTER TABLE "payments" ADD CONSTRAINT "payments_amount" CHECK ("amount" > 0);
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_amount" CHECK ("amount" > 0);
ALTER TABLE "purchases" ADD CONSTRAINT "purchases_total" CHECK ("total" >= 0);
ALTER TABLE "purchase_lines" ADD CONSTRAINT "purchase_lines_amounts" CHECK ("quantity" > 0 AND "cost" >= 0);
-- Compared as text because a new enum value can't be used in the transaction that adds it.
ALTER TABLE "egg_movements" DROP CONSTRAINT "egg_movements_shape";
ALTER TABLE "egg_movements" ADD CONSTRAINT "egg_movements_shape" CHECK (
  ("type"::text = 'count' AND "eggs" IS NULL AND "counted" IS NOT NULL AND "counted" >= 0)
  OR ("type"::text = 'collected' AND "counted" IS NULL AND "eggs" IS NOT NULL AND "eggs" >= 0)
  OR ("type"::text IN ('broken', 'gift', 'home_use') AND "counted" IS NULL AND "eggs" IS NOT NULL AND "eggs" < 0 AND "reason" IS NOT NULL)
  OR ("type"::text = 'sold' AND "counted" IS NULL AND "eggs" IS NOT NULL AND "eggs" < 0 AND "sale_id" IS NOT NULL)
  OR ("type"::text = 'returned' AND "counted" IS NULL AND "eggs" IS NOT NULL AND "eggs" > 0 AND "sale_id" IS NOT NULL)
);
ALTER TABLE "item_movements" ADD CONSTRAINT "item_movements_shape" CHECK (
  ("type" = 'count' AND "quantity" IS NULL AND "counted" IS NOT NULL AND "counted" >= 0)
  OR ("type" = 'received' AND "counted" IS NULL AND "quantity" IS NOT NULL AND "quantity" > 0)
  OR ("type" IN ('used', 'wasted') AND "counted" IS NULL AND "quantity" IS NOT NULL AND "quantity" < 0)
);
