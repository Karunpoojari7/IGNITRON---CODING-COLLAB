#!/usr/bin/env node
/**
 * IGNITRON 2K26 — Production Migration & Automatic P3005 Baseline Runner
 *
 * Safely handles both:
 *   1. Fresh databases -> runs `prisma migrate deploy`.
 *   2. Existing pre-populated production databases (e.g. TiDB Serverless / MySQL
 *      created via `db push` or legacy boot-time DDL without `_prisma_migrations`,
 *      which otherwise fail with Prisma P3005: "The database schema is not empty")
 *      -> idempotently verifies/adds missing tables, columns, and indexes via
 *      INFORMATION_SCHEMA queries (without MySQL stored procedures, which TiDB
 *      Serverless rejects), baselines covered migrations via
 *      `prisma migrate resolve --applied`, and runs `prisma migrate deploy`.
 *
 * Fails fast (exit code 1) if the database is unreachable or a real migration fails.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { PrismaClient } from '@prisma/client';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const require = createRequire(import.meta.url);

const SCHEMA_PATH = path.resolve(__dirname, 'schema.prisma');
const MIGRATIONS_DIR = path.resolve(__dirname, 'migrations');
const PRISMA_CLI_PATH = require.resolve('prisma/build/index.js');

/**
 * Migrations whose full schema objects are verified idempotently by `ensureSchemaParity`.
 * Any future migrations added beyond this list will still execute via `prisma migrate deploy`.
 */
const PARITY_COVERED_MIGRATIONS = [
  '20261031000000_init',
  '20261106000000_add_auth_and_sessions',
  '20261109000000_add_competition_state',
  '20261109010000_add_execution_fields_to_submission',
  '20261109020000_add_workspace_draft',
  '20261112000000_add_announcements_and_leaderboard_publish',
  '20261112010000_add_questions_and_evaluations',
  '20261113000000_add_countdown_fields',
  '20261119145208_add_round2_bug_reports',
  '20261201000000_phase3_indexes_and_submission_uniqueness',
  '20261202000000_round2_locked_language',
  '20261202010000_add_workspace_draft_language_drafts',
];

function runPrismaCli(args) {
  const result = spawnSync(
    process.execPath,
    [PRISMA_CLI_PATH, ...args, `--schema=${SCHEMA_PATH}`],
    { stdio: 'inherit', env: process.env },
  );
  if (result.error) {
    throw result.error;
  }
  if (result.status !== 0) {
    throw new Error(`Prisma command failed (${args.join(' ')}) with exit code ${result.status}`);
  }
}

async function tableExists(prisma, tableName) {
  const rows = await prisma.$queryRawUnsafe(
    `SELECT COUNT(*) AS cnt
     FROM information_schema.TABLES
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?`,
    tableName,
  );
  return Number(rows?.[0]?.cnt ?? 0) > 0;
}

async function columnExists(prisma, tableName, columnName) {
  const rows = await prisma.$queryRawUnsafe(
    `SELECT COUNT(*) AS cnt
     FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    tableName,
    columnName,
  );
  return Number(rows?.[0]?.cnt ?? 0) > 0;
}

async function indexExists(prisma, tableName, indexName) {
  const rows = await prisma.$queryRawUnsafe(
    `SELECT COUNT(*) AS cnt
     FROM information_schema.STATISTICS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = ?`,
    tableName,
    indexName,
  );
  return Number(rows?.[0]?.cnt ?? 0) > 0;
}

async function addColumnIfMissing(prisma, tableName, columnName, columnDef) {
  if (await columnExists(prisma, tableName, columnName)) {
    return;
  }
  console.log(`[deploy-db] Adding missing column \`${tableName}.${columnName}\`...`);
  await prisma.$executeRawUnsafe(
    `ALTER TABLE \`${tableName}\` ADD COLUMN \`${columnName}\` ${columnDef}`,
  );
}

async function addIndexIfMissing(prisma, tableName, indexName, createSql) {
  if (await indexExists(prisma, tableName, indexName)) {
    return;
  }
  console.log(`[deploy-db] Creating missing index \`${indexName}\` on \`${tableName}\`...`);
  await prisma.$executeRawUnsafe(createSql);
}

async function ensureSchemaParity(prisma) {
  console.log('[deploy-db] Verifying idempotent schema parity on existing database...');

  // Auxiliary & Proctoring tables
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS \`team_mcq_answers\` (
      \`id\` VARCHAR(191) NOT NULL,
      \`team_id\` VARCHAR(191) NOT NULL,
      \`question_id\` VARCHAR(191) NOT NULL,
      \`selected_option\` INTEGER NULL,
      \`is_flagged\` BOOLEAN NOT NULL DEFAULT false,
      \`saved_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
      \`updated_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
      PRIMARY KEY (\`id\`),
      UNIQUE INDEX \`team_mcq_answers_team_id_question_id_key\` (\`team_id\`, \`question_id\`),
      INDEX \`team_mcq_answers_team_id_idx\` (\`team_id\`),
      INDEX \`team_mcq_answers_question_id_idx\` (\`question_id\`)
    ) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
  `);

  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS \`team_bug_reports\` (
      \`id\` VARCHAR(191) NOT NULL,
      \`team_id\` VARCHAR(191) NOT NULL,
      \`question_id\` VARCHAR(191) NOT NULL,
      \`bug_key\` VARCHAR(191) NOT NULL,
      \`selected_text\` TEXT NULL,
      \`line_number\` INTEGER NULL,
      \`identified_by\` VARCHAR(191) NULL,
      \`created_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
      PRIMARY KEY (\`id\`),
      UNIQUE INDEX \`team_bug_reports_team_id_question_id_bug_key_key\` (\`team_id\`, \`question_id\`, \`bug_key\`),
      INDEX \`team_bug_reports_team_id_question_id_idx\` (\`team_id\`, \`question_id\`)
    ) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
  `);

  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS \`announcements\` (
      \`id\` VARCHAR(191) NOT NULL,
      \`title\` VARCHAR(191) NOT NULL,
      \`message\` TEXT NOT NULL,
      \`priority\` ENUM('LOW', 'NORMAL', 'HIGH', 'URGENT') NOT NULL DEFAULT 'NORMAL',
      \`is_published\` BOOLEAN NOT NULL DEFAULT false,
      \`published_at\` DATETIME(3) NULL,
      \`author_id\` VARCHAR(191) NULL,
      \`created_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
      \`updated_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
      PRIMARY KEY (\`id\`),
      INDEX \`announcements_is_published_published_at_idx\` (\`is_published\`, \`published_at\`),
      INDEX \`announcements_created_at_idx\` (\`created_at\`)
    ) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
  `);

  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS \`workspace_drafts\` (
      \`id\` VARCHAR(191) NOT NULL,
      \`team_id\` VARCHAR(191) NOT NULL,
      \`round_id\` VARCHAR(191) NOT NULL,
      \`case_number\` INTEGER NOT NULL DEFAULT 1,
      \`source_code\` LONGTEXT NOT NULL,
      \`language\` VARCHAR(191) NOT NULL,
      \`language_drafts\` JSON NULL,
      \`version\` INTEGER NOT NULL DEFAULT 1,
      \`last_edited_by_participant_id\` VARCHAR(191) NULL,
      \`created_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
      \`updated_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
      PRIMARY KEY (\`id\`),
      UNIQUE INDEX \`workspace_drafts_team_id_round_id_case_number_key\` (\`team_id\`, \`round_id\`, \`case_number\`),
      INDEX \`workspace_drafts_team_id_idx\` (\`team_id\`),
      INDEX \`workspace_drafts_round_id_idx\` (\`round_id\`)
    ) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
  `);

  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS \`proctoring_config\` (
      \`id\` VARCHAR(191) NOT NULL DEFAULT 'global',
      \`strict_mode_enabled\` BOOLEAN NOT NULL DEFAULT true,
      \`max_warnings_before_lock\` INTEGER NOT NULL DEFAULT 1,
      \`auto_revoke_threshold\` INTEGER NOT NULL DEFAULT 3,
      \`monitor_copy_events\` BOOLEAN NOT NULL DEFAULT true,
      \`updated_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
      PRIMARY KEY (\`id\`)
    ) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
  `);

  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS \`proctoring_incidents\` (
      \`id\` VARCHAR(191) NOT NULL,
      \`team_id\` VARCHAR(191) NOT NULL,
      \`participant_id\` VARCHAR(191) NOT NULL,
      \`session_id\` VARCHAR(191) NULL,
      \`round_number\` INTEGER NOT NULL,
      \`question_id\` VARCHAR(191) NULL,
      \`arena_type\` VARCHAR(191) NULL,
      \`event_type\` VARCHAR(191) NOT NULL,
      \`confidence\` VARCHAR(191) NOT NULL DEFAULT 'HIGH',
      \`idempotency_key\` VARCHAR(191) NULL,
      \`lock_status_at_event\` VARCHAR(191) NOT NULL DEFAULT 'ACTIVE',
      \`review_status\` VARCHAR(191) NOT NULL DEFAULT 'PENDING',
      \`details\` JSON NULL,
      \`created_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
      PRIMARY KEY (\`id\`),
      UNIQUE INDEX \`proctoring_incidents_idempotency_key_key\` (\`idempotency_key\`),
      INDEX \`proctoring_incidents_team_id_round_number_idx\` (\`team_id\`, \`round_number\`),
      INDEX \`proctoring_incidents_participant_id_round_number_idx\` (\`participant_id\`, \`round_number\`),
      INDEX \`proctoring_incidents_session_id_idx\` (\`session_id\`),
      INDEX \`proctoring_incidents_created_at_idx\` (\`created_at\`)
    ) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
  `);

  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS \`proctoring_audit_logs\` (
      \`id\` VARCHAR(191) NOT NULL,
      \`admin_id\` VARCHAR(191) NULL,
      \`admin_email\` VARCHAR(191) NULL,
      \`admin_name\` VARCHAR(191) NULL,
      \`team_id\` VARCHAR(191) NOT NULL,
      \`participant_id\` VARCHAR(191) NULL,
      \`session_id\` VARCHAR(191) NULL,
      \`action\` VARCHAR(191) NOT NULL,
      \`reason\` TEXT NULL,
      \`previous_state\` VARCHAR(191) NULL,
      \`new_state\` VARCHAR(191) NULL,
      \`created_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
      PRIMARY KEY (\`id\`),
      INDEX \`proctoring_audit_logs_team_id_idx\` (\`team_id\`),
      INDEX \`proctoring_audit_logs_participant_id_idx\` (\`participant_id\`),
      INDEX \`proctoring_audit_logs_created_at_idx\` (\`created_at\`)
    ) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
  `);

  // Missing columns across existing tables
  await addColumnIfMissing(prisma, 'teams', 'must_change_password', 'BOOLEAN NOT NULL DEFAULT true');
  await addColumnIfMissing(prisma, 'teams', 'is_demo', 'BOOLEAN NOT NULL DEFAULT false');
  await addColumnIfMissing(prisma, 'teams', 'last_login_at', 'DATETIME(3) NULL');

  await addColumnIfMissing(prisma, 'competition_rounds', 'is_leaderboard_published', 'BOOLEAN NOT NULL DEFAULT false');
  await addColumnIfMissing(prisma, 'competition_rounds', 'leaderboard_published_at', 'DATETIME(3) NULL');

  await addColumnIfMissing(prisma, 'competition_state', 'countdown_ends_at', 'DATETIME(3) NULL');
  await addColumnIfMissing(prisma, 'competition_state', 'countdown_seconds', 'INTEGER NULL DEFAULT 5');
  await addColumnIfMissing(prisma, 'competition_state', 'pre_round_announced_round', 'INTEGER NULL');

  await addColumnIfMissing(prisma, 'team_round_progress', 'locked_language', 'VARCHAR(191) NULL');
  await addColumnIfMissing(prisma, 'team_round_progress', 'score_breakdown', 'JSON NULL');

  await addColumnIfMissing(prisma, 'evaluations', 'team_id', 'VARCHAR(191) NULL');
  await addColumnIfMissing(prisma, 'evaluations', 'round_number', 'INTEGER NULL');
  await addColumnIfMissing(prisma, 'evaluations', 'criteria_scores', 'JSON NULL');

  await addColumnIfMissing(prisma, 'workspace_drafts', 'case_number', 'INTEGER NOT NULL DEFAULT 1');
  await addColumnIfMissing(prisma, 'workspace_drafts', 'language_drafts', 'JSON NULL');

  await addColumnIfMissing(prisma, 'questions', 'planted_bugs', 'JSON NULL');

  await addColumnIfMissing(prisma, 'team_sessions', 'lock_status', "VARCHAR(191) NOT NULL DEFAULT 'ACTIVE'");
  await addColumnIfMissing(prisma, 'team_sessions', 'locked_at', 'DATETIME(3) NULL');
  await addColumnIfMissing(prisma, 'team_sessions', 'lock_reason', 'TEXT NULL');
  await addColumnIfMissing(prisma, 'team_sessions', 'warning_count', 'INTEGER NOT NULL DEFAULT 0');
  await addColumnIfMissing(prisma, 'team_sessions', 'last_incident_id', 'VARCHAR(191) NULL');

  await addColumnIfMissing(prisma, 'submissions', 'stdin', 'TEXT NULL');
  await addColumnIfMissing(prisma, 'submissions', 'stdout', 'LONGTEXT NULL');
  await addColumnIfMissing(prisma, 'submissions', 'stderr', 'LONGTEXT NULL');
  await addColumnIfMissing(prisma, 'submissions', 'compile_output', 'LONGTEXT NULL');
  await addColumnIfMissing(prisma, 'submissions', 'execution_time', 'DECIMAL(8,4) NULL');
  await addColumnIfMissing(prisma, 'submissions', 'memory_usage', 'INTEGER NULL');
  await addColumnIfMissing(prisma, 'submissions', 'judge0_token', 'VARCHAR(191) NULL');
  await addColumnIfMissing(prisma, 'submissions', 'is_test_run', 'BOOLEAN NOT NULL DEFAULT false');
  await addColumnIfMissing(prisma, 'submissions', 'question_id', 'VARCHAR(191) NULL');
  await addColumnIfMissing(prisma, 'submissions', 'final_submission_key', 'VARCHAR(191) NULL');
  await addColumnIfMissing(prisma, 'submissions', 'test_case_results', 'JSON NULL');

  // Phase 3 unique & composite indexes
  await addIndexIfMissing(
    prisma,
    'submissions',
    'submissions_final_submission_key_key',
    'CREATE UNIQUE INDEX `submissions_final_submission_key_key` ON `submissions`(`final_submission_key`)',
  );
  await addIndexIfMissing(
    prisma,
    'submissions',
    'idx_sub_team_round_test_q',
    'CREATE INDEX `idx_sub_team_round_test_q` ON `submissions`(`team_id`, `round_id`, `is_test_run`, `question_id`)',
  );
  await addIndexIfMissing(
    prisma,
    'team_round_progress',
    'idx_trp_round_elig_score_sub',
    'CREATE INDEX `idx_trp_round_elig_score_sub` ON `team_round_progress`(`round_id`, `eligibility_status`, `score`, `submitted_at`)',
  );
  await addIndexIfMissing(
    prisma,
    'activity_logs',
    'idx_act_action_created',
    'CREATE INDEX `idx_act_action_created` ON `activity_logs`(`action`, `created_at`)',
  );
  await addIndexIfMissing(
    prisma,
    'team_sessions',
    'idx_ts_team_part_lock',
    'CREATE INDEX `idx_ts_team_part_lock` ON `team_sessions`(`team_id`, `participant_id`, `lock_status`)',
  );
  await addIndexIfMissing(
    prisma,
    'proctoring_incidents',
    'idx_proc_inc_dedup',
    'CREATE INDEX `idx_proc_inc_dedup` ON `proctoring_incidents`(`team_id`, `participant_id`, `round_number`, `event_type`, `created_at`)',
  );

  // Normalize stale Round 3 names if present
  await prisma
    .$executeRawUnsafe(
      `UPDATE \`competition_rounds\` SET \`name\` = 'Round 3: Final Coding' WHERE \`round_number\` = 3 AND \`name\` LIKE '%Boss%';`,
    )
    .catch(() => {});
  await prisma
    .$executeRawUnsafe(
      `UPDATE \`competition_rounds\` SET \`description\` = REPLACE(\`description\`, 'Boss', '') WHERE \`description\` LIKE '%Boss%';`,
    )
    .catch(() => {});

  console.log('[deploy-db] Schema parity verified.');
}

async function main() {
  const prisma = new PrismaClient();
  try {
    console.log('[deploy-db] Connecting to database to inspect migration state...');
    await prisma.$connect();

    const hasTeamsTable = await tableExists(prisma, 'teams');
    const hasMigrationsTable = await tableExists(prisma, '_prisma_migrations');

    let appliedNames = new Set();
    if (hasMigrationsTable) {
      const appliedRows = await prisma.$queryRawUnsafe(
        `SELECT migration_name FROM \`_prisma_migrations\` WHERE finished_at IS NOT NULL`,
      );
      appliedNames = new Set(appliedRows.map((r) => r.migration_name));
    }

    const diskMigrations = fs
      .readdirSync(MIGRATIONS_DIR, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name)
      .sort();

    if (hasTeamsTable && (!hasMigrationsTable || appliedNames.size === 0)) {
      // Production DB was previously initialized without `_prisma_migrations` (P3005 condition).
      console.log(
        '[deploy-db] Existing non-empty database detected without Prisma migration history (P3005). Running automatic schema parity & baseline...',
      );
      await ensureSchemaParity(prisma);
      await prisma.$disconnect();

      for (const name of PARITY_COVERED_MIGRATIONS) {
        if (diskMigrations.includes(name)) {
          console.log(`[deploy-db] Baselining migration: ${name}`);
          runPrismaCli(['migrate', 'resolve', '--applied', name]);
        }
      }
    } else if (hasTeamsTable) {
      // Check if runtime-created Phase 3 tables/columns exist before their migrations were tracked.
      const pendingCovered = PARITY_COVERED_MIGRATIONS.filter(
        (name) => diskMigrations.includes(name) && !appliedNames.has(name),
      );
      const hasLegacyPhase3Objects =
        (await tableExists(prisma, 'proctoring_config')) ||
        (await columnExists(prisma, 'team_sessions', 'lock_status')) ||
        (await columnExists(prisma, 'workspace_drafts', 'language_drafts')) ||
        (await columnExists(prisma, 'team_round_progress', 'locked_language'));

      if (pendingCovered.length > 0 && hasLegacyPhase3Objects) {
        console.log(
          '[deploy-db] Existing tables/columns overlap untracked migrations. Ensuring parity and resolving covered migrations...',
        );
        await ensureSchemaParity(prisma);
        await prisma.$disconnect();

        for (const name of pendingCovered) {
          console.log(`[deploy-db] Marking covered migration as applied: ${name}`);
          runPrismaCli(['migrate', 'resolve', '--applied', name]);
        }
      } else {
        await prisma.$disconnect();
      }
    } else {
      console.log('[deploy-db] Fresh database detected. Running standard Prisma migrations...');
      await prisma.$disconnect();
    }

    console.log('[deploy-db] Executing `prisma migrate deploy`...');
    runPrismaCli(['migrate', 'deploy']);
    console.log('[deploy-db] Database is ready.');
  } catch (err) {
    console.error('[deploy-db] Fatal database migration error:', err?.message || err);
    try {
      await prisma.$disconnect();
    } catch {
      // ignore disconnect errors on failure path
    }
    process.exit(1);
  }
}

main();
