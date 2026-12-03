-- Migration: Add attempt archival fields to team_round_progress & submissions,
-- and historical archive flags to proctoring_incidents.

ALTER TABLE `team_round_progress`
  ADD COLUMN `attempt_number` INT NOT NULL DEFAULT 1,
  ADD COLUMN `last_restarted_at` DATETIME(3) NULL;

ALTER TABLE `submissions`
  ADD COLUMN `attempt_number` INT NOT NULL DEFAULT 1,
  ADD COLUMN `is_archived` BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN `exclude_from_history` BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN `archived_at` DATETIME(3) NULL,
  ADD COLUMN `archived_by_admin_id` VARCHAR(191) NULL;

CREATE INDEX `submissions_is_archived_idx` ON `submissions`(`is_archived`);

ALTER TABLE `proctoring_incidents`
  ADD COLUMN `is_archived` BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN `archived_at` DATETIME(3) NULL;

CREATE INDEX `proctoring_incidents_is_archived_idx` ON `proctoring_incidents`(`is_archived`);
