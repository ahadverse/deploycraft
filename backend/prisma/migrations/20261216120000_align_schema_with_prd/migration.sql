-- CreateEnum
CREATE TYPE "project_status" AS ENUM ('ACTIVE', 'SUSPENDED');

-- AlterEnum
ALTER TYPE "deployment_step_name" ADD VALUE 'START';

-- AlterEnum
ALTER TYPE "deployment_trigger" RENAME VALUE 'WEBHOOK' TO 'PUSH';
ALTER TYPE "deployment_trigger" ADD VALUE 'PR';

-- AlterEnum
ALTER TYPE "domain_ssl_status" ADD VALUE 'VERIFIED';

-- AlterEnum
BEGIN;
CREATE TYPE "environment_status_new" AS ENUM ('IDLE', 'HEALTHY', 'DEGRADED', 'DOWN');
ALTER TABLE "public"."environments" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "environments" ALTER COLUMN "status" TYPE "environment_status_new" USING ("status"::text::"environment_status_new");
ALTER TYPE "environment_status" RENAME TO "environment_status_old";
ALTER TYPE "environment_status_new" RENAME TO "environment_status";
DROP TYPE "public"."environment_status_old";
ALTER TABLE "environments" ALTER COLUMN "status" SET DEFAULT 'IDLE';
COMMIT;

-- AlterEnum
BEGIN;
CREATE TYPE "incident_severity_new" AS ENUM ('SEV1', 'SEV2', 'SEV3', 'SEV4');
ALTER TABLE "incidents" ALTER COLUMN "severity" TYPE "incident_severity_new" USING ("severity"::text::"incident_severity_new");
ALTER TYPE "incident_severity" RENAME TO "incident_severity_old";
ALTER TYPE "incident_severity_new" RENAME TO "incident_severity";
DROP TYPE "public"."incident_severity_old";
COMMIT;

-- AlterEnum
BEGIN;
CREATE TYPE "incident_status_new" AS ENUM ('OPEN', 'INVESTIGATING', 'MITIGATED', 'RESOLVED', 'CLOSED');
ALTER TABLE "public"."incidents" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "incidents" ALTER COLUMN "status" TYPE "incident_status_new" USING ("status"::text::"incident_status_new");
ALTER TYPE "incident_status" RENAME TO "incident_status_old";
ALTER TYPE "incident_status_new" RENAME TO "incident_status";
DROP TYPE "public"."incident_status_old";
ALTER TABLE "incidents" ALTER COLUMN "status" SET DEFAULT 'OPEN';
COMMIT;

-- AlterEnum
ALTER TYPE "platform_role" RENAME VALUE 'ADMIN' TO 'SUPER_ADMIN';

-- AlterEnum
BEGIN;
CREATE TYPE "release_status_new" AS ENUM ('PLANNED', 'IN_PROGRESS', 'RELEASED', 'ROLLED_BACK');
ALTER TABLE "public"."releases" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "releases" ALTER COLUMN "status" TYPE "release_status_new" USING ("status"::text::"release_status_new");
ALTER TYPE "release_status" RENAME TO "release_status_old";
ALTER TYPE "release_status_new" RENAME TO "release_status";
DROP TYPE "public"."release_status_old";
ALTER TABLE "releases" ALTER COLUMN "status" SET DEFAULT 'PLANNED';
COMMIT;

-- DropForeignKey
ALTER TABLE "abuse_reports" DROP CONSTRAINT "abuse_reports_user_id_fkey";

-- DropForeignKey
ALTER TABLE "incidents" DROP CONSTRAINT "incidents_deployment_id_fkey";

-- AlterTable
ALTER TABLE "abuse_reports" ADD COLUMN     "note" TEXT,
ADD COLUMN     "project_id" INTEGER NOT NULL,
ADD COLUMN     "reporter_email" VARCHAR(255) NOT NULL,
ALTER COLUMN "user_id" DROP NOT NULL;

-- AlterTable
ALTER TABLE "audit_logs" ADD COLUMN     "owner_id" INTEGER;

-- AlterTable
ALTER TABLE "deployments" ADD COLUMN     "rollback_reason" TEXT,
ALTER COLUMN "trigger" SET DEFAULT 'PUSH';

-- AlterTable
ALTER TABLE "incidents" ADD COLUMN     "environment_id" INTEGER NOT NULL,
ALTER COLUMN "deployment_id" SET NOT NULL,
ALTER COLUMN "status" SET DEFAULT 'OPEN';

-- AlterTable
ALTER TABLE "postmortems" ADD COLUMN     "lessons" TEXT;

-- AlterTable
ALTER TABLE "projects" ADD COLUMN     "install_command" VARCHAR(255),
ADD COLUMN     "node_version" VARCHAR(20),
ADD COLUMN     "status" "project_status" NOT NULL DEFAULT 'ACTIVE',
ADD COLUMN     "status_page_enabled" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "releases" ADD COLUMN     "notes" TEXT,
ADD COLUMN     "tag" VARCHAR(100),
ALTER COLUMN "status" SET DEFAULT 'PLANNED';

-- CreateIndex
CREATE INDEX "abuse_reports_project_id_idx" ON "abuse_reports"("project_id");

-- CreateIndex
CREATE INDEX "audit_logs_owner_id_ts_idx" ON "audit_logs"("owner_id", "ts");

-- CreateIndex
CREATE INDEX "incidents_environment_id_idx" ON "incidents"("environment_id");

-- AddForeignKey
ALTER TABLE "abuse_reports" ADD CONSTRAINT "abuse_reports_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "abuse_reports" ADD CONSTRAINT "abuse_reports_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "incidents" ADD CONSTRAINT "incidents_deployment_id_fkey" FOREIGN KEY ("deployment_id") REFERENCES "deployments"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "incidents" ADD CONSTRAINT "incidents_environment_id_fkey" FOREIGN KEY ("environment_id") REFERENCES "environments"("id") ON DELETE CASCADE ON UPDATE CASCADE;
