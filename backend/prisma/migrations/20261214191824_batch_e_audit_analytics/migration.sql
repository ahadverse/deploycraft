-- CreateEnum
CREATE TYPE "audit_action" AS ENUM ('CREATE', 'UPDATE', 'DELETE', 'LOGIN', 'LOGOUT', 'SUSPEND', 'RESUME', 'PUBLISH', 'ROLLBACK');

-- CreateTable
CREATE TABLE "usage_daily" (
    "id" SERIAL NOT NULL,
    "project_id" INTEGER NOT NULL,
    "date" DATE NOT NULL,
    "build_minutes" INTEGER NOT NULL DEFAULT 0,
    "bandwidth" BIGINT NOT NULL DEFAULT 0,
    "cpu_seconds" BIGINT NOT NULL DEFAULT 0,
    "memory_mb_avg" INTEGER NOT NULL DEFAULT 0,
    "storage" BIGINT NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "usage_daily_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "request_stats_hourly" (
    "id" BIGSERIAL NOT NULL,
    "project_id" INTEGER NOT NULL,
    "hour" TIMESTAMP(3) NOT NULL,
    "requests" INTEGER NOT NULL DEFAULT 0,
    "s2xx" INTEGER NOT NULL DEFAULT 0,
    "s4xx" INTEGER NOT NULL DEFAULT 0,
    "s5xx" INTEGER NOT NULL DEFAULT 0,
    "bytes" BIGINT NOT NULL DEFAULT 0,
    "p95_ms" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "request_stats_hourly_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" BIGSERIAL NOT NULL,
    "actor_id" INTEGER,
    "is_admin" BOOLEAN NOT NULL DEFAULT false,
    "action" VARCHAR(100) NOT NULL,
    "resource_type" VARCHAR(100) NOT NULL,
    "resource_id" BIGINT,
    "before" JSONB,
    "after" JSONB,
    "ip" INET,
    "ts" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "prev_hash" CHAR(64),
    "current_hash" CHAR(64) NOT NULL,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "usage_daily_project_id_date_idx" ON "usage_daily"("project_id", "date");

-- CreateIndex
CREATE INDEX "usage_daily_date_idx" ON "usage_daily"("date");

-- CreateIndex
CREATE UNIQUE INDEX "usage_daily_project_id_date_key" ON "usage_daily"("project_id", "date");

-- CreateIndex
CREATE INDEX "request_stats_hourly_project_id_hour_idx" ON "request_stats_hourly"("project_id", "hour");

-- CreateIndex
CREATE INDEX "request_stats_hourly_hour_idx" ON "request_stats_hourly"("hour");

-- CreateIndex
CREATE UNIQUE INDEX "request_stats_hourly_project_id_hour_key" ON "request_stats_hourly"("project_id", "hour");

-- CreateIndex
CREATE UNIQUE INDEX "audit_logs_current_hash_key" ON "audit_logs"("current_hash");

-- CreateIndex
CREATE INDEX "audit_logs_actor_id_ts_idx" ON "audit_logs"("actor_id", "ts");

-- CreateIndex
CREATE INDEX "audit_logs_resource_type_resource_id_idx" ON "audit_logs"("resource_type", "resource_id");

-- CreateIndex
CREATE INDEX "audit_logs_ts_idx" ON "audit_logs"("ts");

-- AddForeignKey
ALTER TABLE "usage_daily" ADD CONSTRAINT "usage_daily_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "request_stats_hourly" ADD CONSTRAINT "request_stats_hourly_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
