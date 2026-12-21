ALTER TABLE "users" ALTER COLUMN "github_id" DROP NOT NULL;
ALTER TABLE "users" ADD COLUMN "google_id" VARCHAR(255);

CREATE UNIQUE INDEX "users_google_id_key" ON "users"("google_id");

ALTER TABLE "users"
ADD CONSTRAINT "users_auth_identity_check"
CHECK ("github_id" IS NOT NULL OR "google_id" IS NOT NULL);
