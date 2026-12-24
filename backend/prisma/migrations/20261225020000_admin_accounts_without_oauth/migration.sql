-- Admin accounts sign in with their own email and password (admin_credentials), not Google/GitHub.
-- A normal user still needs a Google or GitHub identity; admin roles may have none.
ALTER TABLE "users" DROP CONSTRAINT "users_auth_identity_check";

ALTER TABLE "users"
ADD CONSTRAINT "users_auth_identity_check"
CHECK ("github_id" IS NOT NULL OR "google_id" IS NOT NULL OR "platform_role" <> 'USER');
