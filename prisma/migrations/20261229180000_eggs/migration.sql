-- CreateEnum
CREATE TYPE "EggMovementType" AS ENUM ('collected', 'broken', 'gift', 'home_use', 'count');

-- CreateEnum
CREATE TYPE "Approval" AS ENUM ('pending', 'approved', 'declined');

-- CreateEnum
CREATE TYPE "CollectionSession" AS ENUM ('morning', 'afternoon');

-- CreateTable
CREATE TABLE "egg_movements" (
    "id" TEXT NOT NULL,
    "type" "EggMovementType" NOT NULL,
    "eggs" INTEGER,
    "counted" INTEGER,
    "reason" TEXT,
    "note" TEXT,
    "recipient" TEXT,
    "value" INTEGER,
    "approval" "Approval",
    "approved_by_id" TEXT,
    "approved_at" TIMESTAMP(3),
    "approval_note" TEXT,
    "override_reason" TEXT,
    "demo" BOOLEAN NOT NULL DEFAULT false,
    "happened_at" TIMESTAMP(3) NOT NULL,
    "entered_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "entered_by_id" TEXT,
    "voided_at" TIMESTAMP(3),
    "voided_by_id" TEXT,
    "void_reason" TEXT,

    CONSTRAINT "egg_movements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "collections" (
    "id" TEXT NOT NULL,
    "session" "CollectionSession" NOT NULL,
    "good" INTEGER NOT NULL,
    "broken" INTEGER NOT NULL,
    "group_id" TEXT,
    "place_id" TEXT,
    "collected_by_id" TEXT,

    CONSTRAINT "collections_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "egg_movements_happened_at_idx" ON "egg_movements"("happened_at");

-- CreateIndex
CREATE INDEX "egg_movements_type_happened_at_idx" ON "egg_movements"("type", "happened_at");

-- CreateIndex
CREATE INDEX "collections_group_id_idx" ON "collections"("group_id");

-- AddForeignKey
ALTER TABLE "egg_movements" ADD CONSTRAINT "egg_movements_approved_by_id_fkey" FOREIGN KEY ("approved_by_id") REFERENCES "staff"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "egg_movements" ADD CONSTRAINT "egg_movements_entered_by_id_fkey" FOREIGN KEY ("entered_by_id") REFERENCES "staff"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "egg_movements" ADD CONSTRAINT "egg_movements_voided_by_id_fkey" FOREIGN KEY ("voided_by_id") REFERENCES "staff"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "collections" ADD CONSTRAINT "collections_id_fkey" FOREIGN KEY ("id") REFERENCES "egg_movements"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "collections" ADD CONSTRAINT "collections_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "flock_groups"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "collections" ADD CONSTRAINT "collections_place_id_fkey" FOREIGN KEY ("place_id") REFERENCES "places"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "collections" ADD CONSTRAINT "collections_collected_by_id_fkey" FOREIGN KEY ("collected_by_id") REFERENCES "staff"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Rules Prisma can't express
ALTER TABLE "egg_movements" ADD CONSTRAINT "egg_movements_shape" CHECK (
  ("type" = 'count' AND "eggs" IS NULL AND "counted" IS NOT NULL AND "counted" >= 0)
  OR ("type" = 'collected' AND "counted" IS NULL AND "eggs" IS NOT NULL AND "eggs" >= 0)
  OR ("type" IN ('broken', 'gift', 'home_use') AND "counted" IS NULL AND "eggs" IS NOT NULL AND "eggs" < 0 AND "reason" IS NOT NULL)
);
ALTER TABLE "egg_movements" ADD CONSTRAINT "egg_movements_gift" CHECK (
  ("type" = 'gift' AND "recipient" IS NOT NULL AND "approval" IS NOT NULL AND ("value" IS NULL OR "value" >= 0))
  OR ("type" <> 'gift' AND "recipient" IS NULL AND "approval" IS NULL AND "value" IS NULL)
);
ALTER TABLE "collections" ADD CONSTRAINT "collections_eggs" CHECK ("good" >= 0 AND "broken" >= 0 AND "good" + "broken" > 0);
