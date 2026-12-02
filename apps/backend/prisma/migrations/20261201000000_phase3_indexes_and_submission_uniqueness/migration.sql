-- Phase 3: Cover runtime-created proctoring schema + justified composite indexes + final_submission_key
-- Forward-only, idempotent across both fresh DBs and existing DBs (MySQL 8.0)

CREATE TABLE IF NOT EXISTS `proctoring_config` (
  `id` VARCHAR(191) NOT NULL DEFAULT 'global',
  `strict_mode_enabled` BOOLEAN NOT NULL DEFAULT true,
  `max_warnings_before_lock` INTEGER NOT NULL DEFAULT 1,
  `auto_revoke_threshold` INTEGER NOT NULL DEFAULT 3,
  `monitor_copy_events` BOOLEAN NOT NULL DEFAULT true,
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `proctoring_incidents` (
  `id` VARCHAR(191) NOT NULL,
  `team_id` VARCHAR(191) NOT NULL,
  `participant_id` VARCHAR(191) NOT NULL,
  `session_id` VARCHAR(191) NULL,
  `round_number` INTEGER NOT NULL,
  `question_id` VARCHAR(191) NULL,
  `arena_type` VARCHAR(191) NULL,
  `event_type` VARCHAR(191) NOT NULL,
  `confidence` VARCHAR(191) NOT NULL DEFAULT 'HIGH',
  `idempotency_key` VARCHAR(191) NULL,
  `lock_status_at_event` VARCHAR(191) NOT NULL DEFAULT 'ACTIVE',
  `review_status` VARCHAR(191) NOT NULL DEFAULT 'PENDING',
  `details` JSON NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE INDEX `proctoring_incidents_idempotency_key_key` (`idempotency_key`),
  INDEX `proctoring_incidents_team_id_round_number_idx` (`team_id`, `round_number`),
  INDEX `proctoring_incidents_participant_id_round_number_idx` (`participant_id`, `round_number`),
  INDEX `proctoring_incidents_session_id_idx` (`session_id`),
  INDEX `proctoring_incidents_created_at_idx` (`created_at`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `proctoring_audit_logs` (
  `id` VARCHAR(191) NOT NULL,
  `admin_id` VARCHAR(191) NULL,
  `admin_email` VARCHAR(191) NULL,
  `admin_name` VARCHAR(191) NULL,
  `team_id` VARCHAR(191) NOT NULL,
  `participant_id` VARCHAR(191) NULL,
  `session_id` VARCHAR(191) NULL,
  `action` VARCHAR(191) NOT NULL,
  `reason` TEXT NULL,
  `previous_state` VARCHAR(191) NULL,
  `new_state` VARCHAR(191) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  INDEX `proctoring_audit_logs_team_id_idx` (`team_id`),
  INDEX `proctoring_audit_logs_participant_id_idx` (`participant_id`),
  INDEX `proctoring_audit_logs_created_at_idx` (`created_at`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

DROP PROCEDURE IF EXISTS `ignitron_add_col_if_missing`;
CREATE PROCEDURE `ignitron_add_col_if_missing`(
  IN tbl VARCHAR(64),
  IN col VARCHAR(64),
  IN def TEXT
)
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = tbl AND COLUMN_NAME = col
  ) THEN
    SET @sql = CONCAT('ALTER TABLE `', tbl, '` ADD COLUMN `', col, '` ', def);
    PREPARE stmt FROM @sql;
    EXECUTE stmt;
    DEALLOCATE PREPARE stmt;
  END IF;
END;

CALL `ignitron_add_col_if_missing`('team_sessions', 'lock_status', "VARCHAR(191) NOT NULL DEFAULT 'ACTIVE'");
CALL `ignitron_add_col_if_missing`('team_sessions', 'locked_at', 'DATETIME(3) NULL');
CALL `ignitron_add_col_if_missing`('team_sessions', 'lock_reason', 'TEXT NULL');
CALL `ignitron_add_col_if_missing`('team_sessions', 'warning_count', 'INTEGER NOT NULL DEFAULT 0');
CALL `ignitron_add_col_if_missing`('team_sessions', 'last_incident_id', 'VARCHAR(191) NULL');
CALL `ignitron_add_col_if_missing`('submissions', 'final_submission_key', 'VARCHAR(191) NULL');

DROP PROCEDURE IF EXISTS `ignitron_add_col_if_missing`;

DROP PROCEDURE IF EXISTS `ignitron_add_idx_if_missing`;
CREATE PROCEDURE `ignitron_add_idx_if_missing`(
  IN tbl VARCHAR(64),
  IN idx VARCHAR(64),
  IN ddl TEXT
)
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = tbl AND INDEX_NAME = idx
  ) THEN
    SET @sql = ddl;
    PREPARE stmt FROM @sql;
    EXECUTE stmt;
    DEALLOCATE PREPARE stmt;
  END IF;
END;

CALL `ignitron_add_idx_if_missing`('submissions', 'submissions_final_submission_key_key', 'CREATE UNIQUE INDEX `submissions_final_submission_key_key` ON `submissions`(`final_submission_key`)');
CALL `ignitron_add_idx_if_missing`('submissions', 'idx_sub_team_round_test_q', 'CREATE INDEX `idx_sub_team_round_test_q` ON `submissions`(`team_id`, `round_id`, `is_test_run`, `question_id`)');
CALL `ignitron_add_idx_if_missing`('team_round_progress', 'idx_trp_round_elig_score_sub', 'CREATE INDEX `idx_trp_round_elig_score_sub` ON `team_round_progress`(`round_id`, `eligibility_status`, `score`, `submitted_at`)');
CALL `ignitron_add_idx_if_missing`('activity_logs', 'idx_act_action_created', 'CREATE INDEX `idx_act_action_created` ON `activity_logs`(`action`, `created_at`)');
CALL `ignitron_add_idx_if_missing`('team_sessions', 'idx_ts_team_part_lock', 'CREATE INDEX `idx_ts_team_part_lock` ON `team_sessions`(`team_id`, `participant_id`, `lock_status`)');
CALL `ignitron_add_idx_if_missing`('proctoring_incidents', 'idx_proc_inc_dedup', 'CREATE INDEX `idx_proc_inc_dedup` ON `proctoring_incidents`(`team_id`, `participant_id`, `round_number`, `event_type`, `created_at`)');

DROP PROCEDURE IF EXISTS `ignitron_add_idx_if_missing`;
