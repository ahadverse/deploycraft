-- AlterTable
ALTER TABLE "audit_logs" ADD COLUMN     "project_id" INTEGER;

-- CreateIndex
CREATE INDEX "audit_logs_project_id_ts_idx" ON "audit_logs"("project_id", "ts");

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE SET NULL ON UPDATE CASCADE;
