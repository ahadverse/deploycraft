/*
  Warnings:

  - A unique constraint covering the columns `[current_deployment_id]` on the table `environments` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateEnum
CREATE TYPE "deployment_status" AS ENUM ('PENDING', 'BUILDING', 'SUCCESS', 'FAILED', 'CANCELLED', 'ROLLED_BACK');

-- CreateEnum
CREATE TYPE "deployment_trigger" AS ENUM ('WEBHOOK', 'MANUAL', 'ENV_CHANGE', 'CRON', 'ROLLBACK', 'REDEPLOY');

-- CreateEnum
CREATE TYPE "deployment_step_status" AS ENUM ('PENDING', 'RUNNING', 'SUCCESS', 'FAILED', 'SKIPPED');

-- CreateEnum
CREATE TYPE "deployment_step_name" AS ENUM ('CLONE', 'INSTALL', 'BUILD', 'PUSH', 'HEALTH_CHECK', 'TRAFFIC_SWITCH', 'CLEANUP');

-- CreateEnum
CREATE TYPE "cron_run_status" AS ENUM ('RUNNING', 'SUCCESS', 'FAILED');

-- AlterTable
ALTER TABLE "environments" ADD COLUMN     "current_deployment_id" INTEGER;

-- CreateTable
CREATE TABLE "cron_jobs" (
    "id" SERIAL NOT NULL,
    "environment_id" INTEGER NOT NULL,
    "schedule" VARCHAR(100) NOT NULL,
    "target" VARCHAR(500) NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "last_run_at" TIMESTAMP(3),
    "last_status" "cron_run_status",
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cron_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cron_runs" (
    "id" BIGSERIAL NOT NULL,
    "cron_job_id" INTEGER NOT NULL,
    "status" "cron_run_status" NOT NULL DEFAULT 'RUNNING',
    "started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finished_at" TIMESTAMP(3),
    "output" TEXT,

    CONSTRAINT "cron_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "deployments" (
    "id" SERIAL NOT NULL,
    "project_id" INTEGER NOT NULL,
    "environment_id" INTEGER NOT NULL,
    "triggered_by_id" INTEGER,
    "commit_sha" VARCHAR(40) NOT NULL,
    "commit_message" TEXT,
    "commit_author" VARCHAR(255),
    "commit_at" TIMESTAMP(3),
    "branch" VARCHAR(100) NOT NULL,
    "pr_number" INTEGER,
    "trigger" "deployment_trigger" NOT NULL DEFAULT 'WEBHOOK',
    "status" "deployment_status" NOT NULL DEFAULT 'PENDING',
    "image_ref" VARCHAR(500),
    "url" VARCHAR(500),
    "error_message" TEXT,
    "started_at" TIMESTAMP(3),
    "finished_at" TIMESTAMP(3),
    "rollback_of_id" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "deployments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "deployment_steps" (
    "id" SERIAL NOT NULL,
    "deployment_id" INTEGER NOT NULL,
    "name" "deployment_step_name" NOT NULL,
    "status" "deployment_step_status" NOT NULL DEFAULT 'PENDING',
    "started_at" TIMESTAMP(3),
    "finished_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "deployment_steps_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "build_logs" (
    "id" BIGSERIAL NOT NULL,
    "deployment_id" INTEGER NOT NULL,
    "seq" INTEGER NOT NULL,
    "line" TEXT NOT NULL,
    "ts" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "build_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "cron_jobs_environment_id_idx" ON "cron_jobs"("environment_id");

-- CreateIndex
CREATE INDEX "cron_jobs_enabled_idx" ON "cron_jobs"("enabled");

-- CreateIndex
CREATE INDEX "cron_runs_cron_job_id_started_at_idx" ON "cron_runs"("cron_job_id", "started_at");

-- CreateIndex
CREATE INDEX "deployments_environment_id_status_idx" ON "deployments"("environment_id", "status");

-- CreateIndex
CREATE INDEX "deployments_project_id_created_at_idx" ON "deployments"("project_id", "created_at");

-- CreateIndex
CREATE INDEX "deployments_commit_sha_idx" ON "deployments"("commit_sha");

-- CreateIndex
CREATE INDEX "deployment_steps_deployment_id_idx" ON "deployment_steps"("deployment_id");

-- CreateIndex
CREATE INDEX "build_logs_deployment_id_seq_idx" ON "build_logs"("deployment_id", "seq");

-- CreateIndex
CREATE UNIQUE INDEX "environments_current_deployment_id_key" ON "environments"("current_deployment_id");

-- AddForeignKey
ALTER TABLE "cron_jobs" ADD CONSTRAINT "cron_jobs_environment_id_fkey" FOREIGN KEY ("environment_id") REFERENCES "environments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cron_runs" ADD CONSTRAINT "cron_runs_cron_job_id_fkey" FOREIGN KEY ("cron_job_id") REFERENCES "cron_jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deployments" ADD CONSTRAINT "deployments_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deployments" ADD CONSTRAINT "deployments_environment_id_fkey" FOREIGN KEY ("environment_id") REFERENCES "environments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deployments" ADD CONSTRAINT "deployments_triggered_by_id_fkey" FOREIGN KEY ("triggered_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deployments" ADD CONSTRAINT "deployments_rollback_of_id_fkey" FOREIGN KEY ("rollback_of_id") REFERENCES "deployments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deployment_steps" ADD CONSTRAINT "deployment_steps_deployment_id_fkey" FOREIGN KEY ("deployment_id") REFERENCES "deployments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "build_logs" ADD CONSTRAINT "build_logs_deployment_id_fkey" FOREIGN KEY ("deployment_id") REFERENCES "deployments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "environments" ADD CONSTRAINT "environments_current_deployment_id_fkey" FOREIGN KEY ("current_deployment_id") REFERENCES "deployments"("id") ON DELETE SET NULL ON UPDATE CASCADE;
