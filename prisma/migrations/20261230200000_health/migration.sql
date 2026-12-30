-- CreateEnum
CREATE TYPE "ProductKind" AS ENUM ('vaccine', 'medicine');

-- CreateEnum
CREATE TYPE "GivingMethod" AS ENUM ('drinking_water', 'eye_drop', 'injection', 'spray', 'wing_stab', 'feed', 'other');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "EggMovementType" ADD VALUE 'held';
ALTER TYPE "EggMovementType" ADD VALUE 'released';
ALTER TYPE "EggMovementType" ADD VALUE 'thrown_away';

-- AlterTable
ALTER TABLE "business_details" ADD COLUMN     "vet_name" TEXT,
ADD COLUMN     "vet_phone" TEXT;

-- AlterTable
ALTER TABLE "collections" ADD COLUMN     "apart" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "egg_movements" ADD COLUMN     "held" INTEGER,
ADD COLUMN     "treatment_id" TEXT;

-- CreateTable
CREATE TABLE "flock_batches" (
    "id" TEXT NOT NULL,
    "group_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "hatched_on" DATE,
    "hatch_guess" BOOLEAN NOT NULL DEFAULT false,
    "arrived_on" DATE,
    "source" TEXT,
    "note" TEXT,
    "reminders_from" DATE,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "flock_batches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "health_products" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" "ProductKind" NOT NULL,
    "description" TEXT,
    "protects" TEXT,
    "method" "GivingMethod",
    "dose" TEXT,
    "storage" TEXT,
    "precautions" TEXT,
    "withdrawal_days" INTEGER,
    "source" TEXT,
    "photo_id" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "approved_at" TIMESTAMP(3),
    "approved_by_id" TEXT,
    "vet_name" TEXT,
    "vet_date" DATE,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "health_products_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "health_rules" (
    "id" TEXT NOT NULL,
    "product_id" TEXT NOT NULL,
    "age_days" INTEGER,
    "repeat_days" INTEGER,
    "note" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "health_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "treatments" (
    "id" TEXT NOT NULL,
    "product_id" TEXT NOT NULL,
    "batch_id" TEXT NOT NULL,
    "rule_id" TEXT,
    "birds" INTEGER NOT NULL,
    "dose" TEXT,
    "method" "GivingMethod",
    "lot_number" TEXT,
    "expires_on" DATE,
    "withdrawal_days" INTEGER,
    "eggs_apart" BOOLEAN NOT NULL DEFAULT false,
    "override_reason" TEXT,
    "note" TEXT,
    "photo_id" TEXT,
    "happened_at" TIMESTAMP(3) NOT NULL,
    "entered_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "entered_by_id" TEXT NOT NULL,
    "given_by_id" TEXT,
    "voided_at" TIMESTAMP(3),
    "voided_by_id" TEXT,
    "void_reason" TEXT,

    CONSTRAINT "treatments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "photos" (
    "id" TEXT NOT NULL,
    "data" BYTEA NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "photos_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "flock_batches_group_id_idx" ON "flock_batches"("group_id");

-- CreateIndex
CREATE UNIQUE INDEX "health_products_name_key" ON "health_products"("name");

-- CreateIndex
CREATE INDEX "health_rules_product_id_idx" ON "health_rules"("product_id");

-- CreateIndex
CREATE INDEX "treatments_batch_id_happened_at_idx" ON "treatments"("batch_id", "happened_at");

-- CreateIndex
CREATE INDEX "treatments_product_id_idx" ON "treatments"("product_id");

-- CreateIndex
CREATE INDEX "egg_movements_treatment_id_idx" ON "egg_movements"("treatment_id");

-- AddForeignKey
ALTER TABLE "egg_movements" ADD CONSTRAINT "egg_movements_treatment_id_fkey" FOREIGN KEY ("treatment_id") REFERENCES "treatments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "flock_batches" ADD CONSTRAINT "flock_batches_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "flock_groups"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "health_products" ADD CONSTRAINT "health_products_photo_id_fkey" FOREIGN KEY ("photo_id") REFERENCES "photos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "health_products" ADD CONSTRAINT "health_products_approved_by_id_fkey" FOREIGN KEY ("approved_by_id") REFERENCES "staff"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "health_rules" ADD CONSTRAINT "health_rules_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "health_products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "treatments" ADD CONSTRAINT "treatments_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "health_products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "treatments" ADD CONSTRAINT "treatments_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "flock_batches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "treatments" ADD CONSTRAINT "treatments_rule_id_fkey" FOREIGN KEY ("rule_id") REFERENCES "health_rules"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "treatments" ADD CONSTRAINT "treatments_photo_id_fkey" FOREIGN KEY ("photo_id") REFERENCES "photos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "treatments" ADD CONSTRAINT "treatments_entered_by_id_fkey" FOREIGN KEY ("entered_by_id") REFERENCES "staff"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "treatments" ADD CONSTRAINT "treatments_given_by_id_fkey" FOREIGN KEY ("given_by_id") REFERENCES "staff"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "treatments" ADD CONSTRAINT "treatments_voided_by_id_fkey" FOREIGN KEY ("voided_by_id") REFERENCES "staff"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Rules the database keeps by itself. New enum values can only be compared as text inside this migration.
ALTER TABLE "egg_movements" DROP CONSTRAINT "egg_movements_shape";
ALTER TABLE "egg_movements" ADD CONSTRAINT "egg_movements_shape" CHECK (
  ("type"::text = 'count' AND "eggs" IS NULL AND "held" IS NULL AND "counted" IS NOT NULL AND "counted" >= 0)
  OR ("type"::text = 'collected' AND "counted" IS NULL AND "eggs" IS NOT NULL AND "eggs" >= 0 AND ("held" IS NULL OR ("held" >= 0 AND "eggs" = 0)))
  OR ("type"::text IN ('broken', 'gift', 'home_use') AND "counted" IS NULL AND "held" IS NULL AND "eggs" IS NOT NULL AND "eggs" < 0 AND "reason" IS NOT NULL)
  OR ("type"::text = 'sold' AND "counted" IS NULL AND "held" IS NULL AND "eggs" IS NOT NULL AND "eggs" < 0 AND "sale_id" IS NOT NULL)
  OR ("type"::text = 'returned' AND "counted" IS NULL AND "held" IS NULL AND "eggs" IS NOT NULL AND "eggs" > 0 AND "sale_id" IS NOT NULL)
  OR ("type"::text = 'held' AND "counted" IS NULL AND "eggs" IS NOT NULL AND "held" IS NOT NULL AND "eggs" < 0 AND "held" = -"eggs" AND "treatment_id" IS NOT NULL)
  OR ("type"::text = 'released' AND "counted" IS NULL AND "eggs" IS NOT NULL AND "held" IS NOT NULL AND "eggs" > 0 AND "held" = -"eggs" AND "reason" IS NOT NULL)
  OR ("type"::text = 'thrown_away' AND "counted" IS NULL AND "eggs" IS NOT NULL AND "held" IS NOT NULL AND "eggs" = 0 AND "held" < 0 AND "reason" IS NOT NULL)
);
ALTER TABLE "health_rules" ADD CONSTRAINT "health_rules_when" CHECK (("age_days" IS NOT NULL OR "repeat_days" IS NOT NULL) AND ("age_days" IS NULL OR "age_days" >= 0) AND ("repeat_days" IS NULL OR "repeat_days" > 0));
ALTER TABLE "health_products" ADD CONSTRAINT "health_products_approved" CHECK (
  "approved_at" IS NULL OR ("vet_name" IS NOT NULL AND "vet_date" IS NOT NULL AND "source" IS NOT NULL AND "photo_id" IS NOT NULL AND "protects" IS NOT NULL AND "method" IS NOT NULL AND "dose" IS NOT NULL AND "withdrawal_days" IS NOT NULL)
);
ALTER TABLE "health_products" ADD CONSTRAINT "health_products_withdrawal" CHECK ("withdrawal_days" IS NULL OR "withdrawal_days" >= 0);
ALTER TABLE "treatments" ADD CONSTRAINT "treatments_numbers" CHECK ("birds" > 0 AND ("withdrawal_days" IS NULL OR "withdrawal_days" >= 0));
