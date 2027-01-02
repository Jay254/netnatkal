-- A staff member's own photo, shown instead of their initials. One small square JPEG each (the browser crops and
-- shrinks it before sending), kept in the database because the hosting has no disk to keep files on.
CREATE TABLE "staff_photos" (
    "staff_id" TEXT NOT NULL,
    "image" BYTEA NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "staff_photos_pkey" PRIMARY KEY ("staff_id")
);

ALTER TABLE "staff_photos" ADD CONSTRAINT "staff_photos_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "staff"("id") ON DELETE CASCADE ON UPDATE CASCADE;
