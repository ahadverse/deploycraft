-- CreateEnum
CREATE TYPE "platform_role" AS ENUM ('USER', 'ADMIN', 'SUB_ADMIN');

-- CreateEnum
CREATE TYPE "user_status" AS ENUM ('ACTIVE', 'SUSPENDED');

-- CreateTable
CREATE TABLE "plans" (
    "id" SERIAL NOT NULL,
    "name" VARCHAR(50) NOT NULL,
    "max_projects" INTEGER NOT NULL,
    "build_minutes" INTEGER NOT NULL,
    "bandwidth_gb" INTEGER NOT NULL,
    "memory_mb" INTEGER NOT NULL,
    "cpu" DECIMAL(4,2) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "plans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "users" (
    "id" SERIAL NOT NULL,
    "github_id" BIGINT NOT NULL,
    "name" VARCHAR(255),
    "email" VARCHAR(255),
    "avatar" VARCHAR(500),
    "platform_role" "platform_role" NOT NULL DEFAULT 'USER',
    "plan_id" INTEGER NOT NULL,
    "status" "user_status" NOT NULL DEFAULT 'ACTIVE',
    "suspended_reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "plans_name_key" ON "plans"("name");

-- CreateIndex
CREATE UNIQUE INDEX "users_github_id_key" ON "users"("github_id");

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "plans"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
