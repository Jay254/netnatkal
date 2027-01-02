-- Which browser and system each staff sign-in came from, and when it was last used, so My account can list them
-- ("Chrome on Windows, last used today") and sign one out. Sessions made before this show their sign-in time.
ALTER TABLE "staff_sessions" ADD COLUMN "user_agent" TEXT;
ALTER TABLE "staff_sessions" ADD COLUMN "last_used_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
UPDATE "staff_sessions" SET "last_used_at" = "created_at";
