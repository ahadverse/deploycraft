-- Usage belongs to the account and outlives the project, so deleting projects does not empty
-- the month's total. CPU and memory are measured in small steps, which whole numbers would lose.
ALTER TABLE "usage_daily"
  ADD COLUMN "user_id" INTEGER,
  ADD COLUMN "memory_samples" INTEGER NOT NULL DEFAULT 0,
  ALTER COLUMN "project_id" DROP NOT NULL,
  ALTER COLUMN "cpu_seconds" SET DATA TYPE DOUBLE PRECISION,
  ALTER COLUMN "memory_mb_avg" SET DATA TYPE DOUBLE PRECISION;

UPDATE "usage_daily" SET "user_id" = "projects"."user_id"
FROM "projects" WHERE "projects"."id" = "usage_daily"."project_id";

ALTER TABLE "usage_daily" ALTER COLUMN "user_id" SET NOT NULL;

ALTER TABLE "usage_daily" DROP CONSTRAINT "usage_daily_project_id_fkey";
ALTER TABLE "usage_daily" ADD CONSTRAINT "usage_daily_project_id_fkey"
  FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "usage_daily" ADD CONSTRAINT "usage_daily_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE INDEX "usage_daily_user_id_date_idx" ON "usage_daily"("user_id", "date");
