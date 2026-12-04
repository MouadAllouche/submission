-- CreateEnum
CREATE TYPE "role" AS ENUM ('admin', 'business', 'marketing', 'technical');

-- CreateEnum
CREATE TYPE "session_subject" AS ENUM ('team', 'staff');

-- CreateEnum
CREATE TYPE "deliverable_kind" AS ENUM ('marketing', 'business', 'evidence');

-- CreateEnum
CREATE TYPE "file_status" AS ENUM ('active', 'replaced');

-- CreateEnum
CREATE TYPE "score_criterion" AS ENUM ('business', 'validation', 'marketing', 'technical');

-- CreateEnum
CREATE TYPE "github_check_status" AS ENUM ('pending', 'verified', 'post_deadline_changes', 'inconclusive', 'failed');

-- CreateEnum
CREATE TYPE "audit_actor_type" AS ENUM ('team', 'staff', 'system');

-- CreateTable
CREATE TABLE "teams" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "name_key" TEXT NOT NULL,
    "code_digest" VARCHAR(64) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "teams_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "participants" (
    "id" UUID NOT NULL,
    "team_id" UUID NOT NULL,
    "registration_id" TEXT NOT NULL,
    "first_name" TEXT NOT NULL,
    "family_name" TEXT NOT NULL,
    "checkin_status_raw" TEXT,
    "checkin_at_raw" TEXT,
    "checkin_method_raw" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "participants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "staff_users" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "role" "role" NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "staff_users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "subject_type" "session_subject" NOT NULL,
    "team_id" UUID,
    "staff_id" UUID,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "submission_period" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "opens_at" TIMESTAMPTZ(6),
    "closes_at" TIMESTAMPTZ(6),
    "activated" BOOLEAN NOT NULL DEFAULT false,
    "timezone" TEXT NOT NULL DEFAULT 'Africa/Algiers',
    "updated_by" UUID,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "submission_period_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "submissions" (
    "id" UUID NOT NULL,
    "team_id" UUID NOT NULL,
    "github_url" TEXT,
    "design_url" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "submissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "deliverable_files" (
    "id" UUID NOT NULL,
    "team_id" UUID NOT NULL,
    "kind" "deliverable_kind" NOT NULL,
    "original_filename" TEXT NOT NULL,
    "storage_key" TEXT NOT NULL,
    "size_bytes" BIGINT NOT NULL,
    "sha256" TEXT NOT NULL,
    "mime" TEXT NOT NULL DEFAULT 'application/pdf',
    "status" "file_status" NOT NULL DEFAULT 'active',
    "uploaded_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "deliverable_files_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "scores" (
    "id" UUID NOT NULL,
    "team_id" UUID NOT NULL,
    "criterion" "score_criterion" NOT NULL,
    "points" INTEGER NOT NULL,
    "evaluator_id" UUID NOT NULL,
    "evaluator_role" "role" NOT NULL,
    "comment" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "scores_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ranking_publication" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "published" BOOLEAN NOT NULL DEFAULT false,
    "published_at" TIMESTAMPTZ(6),
    "published_by" UUID,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "ranking_publication_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "github_checks" (
    "id" UUID NOT NULL,
    "team_id" UUID NOT NULL,
    "status" "github_check_status" NOT NULL DEFAULT 'pending',
    "initial_sha" TEXT,
    "final_sha" TEXT,
    "pushed_at_seen" TIMESTAMPTZ(6),
    "details" JSONB,
    "checked_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "github_checks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "github_deliveries" (
    "delivery_id" TEXT NOT NULL,
    "team_id" UUID,
    "received_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processed_at" TIMESTAMPTZ(6),

    CONSTRAINT "github_deliveries_pkey" PRIMARY KEY ("delivery_id")
);

-- CreateTable
CREATE TABLE "import_runs" (
    "id" UUID NOT NULL,
    "admin_id" UUID NOT NULL,
    "file_sha256" TEXT NOT NULL,
    "counts" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "import_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_log" (
    "id" UUID NOT NULL,
    "actor_type" "audit_actor_type" NOT NULL,
    "actor_id" TEXT,
    "action" TEXT NOT NULL,
    "target" TEXT,
    "meta" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_log_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "teams_code_digest_key" ON "teams"("code_digest");

-- CreateIndex
CREATE INDEX "teams_name_key_idx" ON "teams"("name_key");

-- CreateIndex
CREATE UNIQUE INDEX "participants_registration_id_key" ON "participants"("registration_id");

-- CreateIndex
CREATE INDEX "participants_team_id_idx" ON "participants"("team_id");

-- CreateIndex
CREATE UNIQUE INDEX "staff_users_email_key" ON "staff_users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "staff_users_id_role_key" ON "staff_users"("id", "role");

-- CreateIndex
CREATE UNIQUE INDEX "sessions_token_hash_key" ON "sessions"("token_hash");

-- CreateIndex
CREATE INDEX "sessions_expires_at_idx" ON "sessions"("expires_at");

-- CreateIndex
CREATE INDEX "sessions_team_id_idx" ON "sessions"("team_id");

-- CreateIndex
CREATE INDEX "sessions_staff_id_idx" ON "sessions"("staff_id");

-- CreateIndex
CREATE UNIQUE INDEX "submissions_team_id_key" ON "submissions"("team_id");

-- CreateIndex
CREATE UNIQUE INDEX "deliverable_files_storage_key_key" ON "deliverable_files"("storage_key");

-- CreateIndex
CREATE INDEX "deliverable_files_team_id_kind_status_idx" ON "deliverable_files"("team_id", "kind", "status");

-- CreateIndex
CREATE INDEX "scores_evaluator_id_idx" ON "scores"("evaluator_id");

-- CreateIndex
CREATE UNIQUE INDEX "scores_team_id_criterion_key" ON "scores"("team_id", "criterion");

-- CreateIndex
CREATE INDEX "github_checks_team_id_checked_at_idx" ON "github_checks"("team_id", "checked_at");

-- CreateIndex
CREATE INDEX "github_deliveries_team_id_idx" ON "github_deliveries"("team_id");

-- CreateIndex
CREATE INDEX "import_runs_admin_id_idx" ON "import_runs"("admin_id");

-- CreateIndex
CREATE INDEX "audit_log_created_at_idx" ON "audit_log"("created_at");

-- CreateIndex
CREATE INDEX "audit_log_actor_type_actor_id_idx" ON "audit_log"("actor_type", "actor_id");

-- AddForeignKey
ALTER TABLE "participants" ADD CONSTRAINT "participants_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "teams"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "teams"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "staff_users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "submission_period" ADD CONSTRAINT "submission_period_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "staff_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "teams"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deliverable_files" ADD CONSTRAINT "deliverable_files_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "teams"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scores" ADD CONSTRAINT "scores_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "teams"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scores" ADD CONSTRAINT "scores_evaluator_id_evaluator_role_fkey" FOREIGN KEY ("evaluator_id", "evaluator_role") REFERENCES "staff_users"("id", "role") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ranking_publication" ADD CONSTRAINT "ranking_publication_published_by_fkey" FOREIGN KEY ("published_by") REFERENCES "staff_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "github_checks" ADD CONSTRAINT "github_checks_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "teams"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "github_deliveries" ADD CONSTRAINT "github_deliveries_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "teams"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import_runs" ADD CONSTRAINT "import_runs_admin_id_fkey" FOREIGN KEY ("admin_id") REFERENCES "staff_users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- Hand-written constraints (not expressible in the Prisma schema language)
-- ---------------------------------------------------------------------------

-- Team codes: only a lowercase hex HMAC-SHA-256 digest may be stored (D-17/D-25).
ALTER TABLE "teams" ADD CONSTRAINT "teams_code_digest_hmac_check"
  CHECK ("code_digest" ~ '^[0-9a-f]{64}$');

-- A session belongs to exactly one subject type.
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_subject_consistency_check"
  CHECK (
    ("subject_type" = 'team' AND "team_id" IS NOT NULL AND "staff_id" IS NULL)
    OR ("subject_type" = 'staff' AND "staff_id" IS NOT NULL AND "team_id" IS NULL)
  );

-- Singleton submission-period row; closing must follow opening when both are set.
ALTER TABLE "submission_period" ADD CONSTRAINT "submission_period_singleton_check"
  CHECK ("id" = 1);
ALTER TABLE "submission_period" ADD CONSTRAINT "submission_period_window_check"
  CHECK ("opens_at" IS NULL OR "closes_at" IS NULL OR "closes_at" > "opens_at");

-- PDF size: 20 MiB = 20,971,520 bytes, per file, strict upper bound (D-31).
ALTER TABLE "deliverable_files" ADD CONSTRAINT "deliverable_files_size_check"
  CHECK ("size_bytes" > 0 AND "size_bytes" <= 20971520);
ALTER TABLE "deliverable_files" ADD CONSTRAINT "deliverable_files_sha256_check"
  CHECK ("sha256" ~ '^[0-9a-f]{64}$');

-- At most one ACTIVE file per (team, kind); replaced rows keep the history.
CREATE UNIQUE INDEX "deliverable_files_one_active_per_kind"
  ON "deliverable_files" ("team_id", "kind")
  WHERE "status" = 'active';

-- Version-history lookups ordered by upload time.
CREATE INDEX "deliverable_files_team_id_kind_uploaded_at_idx"
  ON "deliverable_files" ("team_id", "kind", "uploaded_at" DESC);

-- Per-criterion maxima sum to 100 (50 + 5 + 20 + 25).
ALTER TABLE "scores" ADD CONSTRAINT "scores_points_range_check"
  CHECK (
    ("criterion" = 'business'   AND "points" >= 0 AND "points" <= 50)
    OR ("criterion" = 'validation' AND "points" >= 0 AND "points" <= 5)
    OR ("criterion" = 'marketing'  AND "points" >= 0 AND "points" <= 20)
    OR ("criterion" = 'technical'  AND "points" >= 0 AND "points" <= 25)
  );

-- A mentor may only score their own criteria; admin overrides are allowed.
ALTER TABLE "scores" ADD CONSTRAINT "scores_evaluator_role_check"
  CHECK (
    "evaluator_role" = 'admin'
    OR ("criterion" IN ('business', 'validation') AND "evaluator_role" = 'business')
    OR ("criterion" = 'marketing' AND "evaluator_role" = 'marketing')
    OR ("criterion" = 'technical' AND "evaluator_role" = 'technical')
  );

-- Singleton ranking-publication row; publishing requires a timestamp.
ALTER TABLE "ranking_publication" ADD CONSTRAINT "ranking_publication_singleton_check"
  CHECK ("id" = 1);
ALTER TABLE "ranking_publication" ADD CONSTRAINT "ranking_publication_published_check"
  CHECK (NOT "published" OR "published_at" IS NOT NULL);
