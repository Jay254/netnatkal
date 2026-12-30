-- Wrong passwords, PINs and codes, counted in the database instead of in the server's memory, so that every copy of the
-- server sees the same count. Only counts: no passwords or PINs are kept here.
CREATE TABLE "failed_attempts" (
    "key" TEXT NOT NULL,
    "count" INTEGER NOT NULL,
    "until" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "failed_attempts_pkey" PRIMARY KEY ("key")
);

CREATE INDEX "failed_attempts_until_idx" ON "failed_attempts"("until");
