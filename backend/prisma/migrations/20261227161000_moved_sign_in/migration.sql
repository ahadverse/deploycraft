-- An account whose only sign-in moved to another account stays, suspended, for the audit log.
ALTER TABLE "users" DROP CONSTRAINT "users_auth_identity_check";

ALTER TABLE "users"
ADD CONSTRAINT "users_auth_identity_check"
CHECK ("github_id" IS NOT NULL OR "google_id" IS NOT NULL OR "platform_role" <> 'USER' OR "status" = 'SUSPENDED');
