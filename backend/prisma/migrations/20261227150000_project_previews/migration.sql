-- CreateTable
CREATE TABLE "project_previews" (
    "project_id" INTEGER NOT NULL,
    "deployment_id" INTEGER NOT NULL,
    "image" BYTEA NOT NULL,
    "taken_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "project_previews_pkey" PRIMARY KEY ("project_id")
);

-- AddForeignKey
ALTER TABLE "project_previews" ADD CONSTRAINT "project_previews_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;
