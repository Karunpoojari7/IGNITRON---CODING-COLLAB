#!/usr/bin/env node
/**
 * IGNITRON 2K26 — Safe MySQL Backup & Isolated Restore Verification Script
 *
 * Usage:
 *   node scripts/backup-mysql.mjs --dry-run
 *   node scripts/backup-mysql.mjs
 *   node scripts/backup-mysql.mjs --verify-restore
 *
 * Security:
 * - Reads DATABASE_URL from environment or .env in memory.
 * - Never logs credentials, passwords, or connection strings.
 * - Stores dumps outside the Git repository (default: ~/.ignitron_backups).
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';

const args = new Set(process.argv.slice(2));
const isDryRun = args.has('--dry-run');
const shouldVerifyRestore = args.has('--verify-restore');

function resolveMysqlBinary(name) {
  const winDefault = `C:\\Program Files\\MySQL\\MySQL Server 8.0\\bin\\${name}.exe`;
  if (process.platform === 'win32' && fs.existsSync(winDefault)) {
    return winDefault;
  }
  return name;
}

function loadDatabaseConfig() {
  let rawUrl = process.env.DATABASE_URL || '';
  if (!rawUrl) {
    const envPath = path.resolve(process.cwd(), '.env');
    if (fs.existsSync(envPath)) {
      const line = fs
        .readFileSync(envPath, 'utf8')
        .split(/\r?\n/)
        .find((l) => l.startsWith('DATABASE_URL='));
      if (line) {
        rawUrl = line.slice('DATABASE_URL='.length).trim().replace(/^["']|["']$/g, '');
      }
    }
  }
  if (!rawUrl) {
    throw new Error('DATABASE_URL is not configured in environment or .env');
  }
  const u = new URL(rawUrl);
  return {
    host: u.hostname,
    port: u.port || '3306',
    user: decodeURIComponent(u.username),
    password: decodeURIComponent(u.password),
    database: u.pathname.replace(/^\//, ''),
  };
}

function main() {
  const db = loadDatabaseConfig();
  const backupDir = process.env.BACKUP_DIR || path.join(os.homedir(), '.ignitron_backups');
  const repoRoot = path.resolve(process.cwd());
  if (path.resolve(backupDir).startsWith(repoRoot)) {
    throw new Error('BACKUP_DIR must be outside the Git repository.');
  }

  const mysqldumpBin = resolveMysqlBinary('mysqldump');
  const mysqlBin = resolveMysqlBinary('mysql');

  if (isDryRun) {
    const ping = spawnSync(
      mysqlBin,
      [`--host=${db.host}`, `--port=${db.port}`, `--user=${db.user}`, '-e', 'SELECT 1;', db.database],
      { env: { ...process.env, MYSQL_PWD: db.password }, encoding: 'utf8' },
    );
    if (ping.status !== 0) {
      throw new Error(`Dry-run MySQL connectivity check failed (exit ${ping.status}).`);
    }
    const ver = spawnSync(mysqldumpBin, ['--version'], { encoding: 'utf8' });
    if (ver.status !== 0) {
      throw new Error(`Dry-run mysqldump binary check failed (exit ${ver.status}).`);
    }
    console.log(
      JSON.stringify({
        mode: 'dry-run',
        database: db.database,
        backupDir,
        connectivity: 'ok',
        mysqldumpAvailable: true,
      }),
    );
    return;
  }

  fs.mkdirSync(backupDir, { recursive: true });
  const ts = new Date().toISOString().replace(/[:.]/g, '-');
  const dumpFile = path.join(backupDir, `${db.database}_${ts}.sql`);
  const shaFile = `${dumpFile}.sha256`;

  const dumpRes = spawnSync(
    mysqldumpBin,
    [
      `--host=${db.host}`,
      `--port=${db.port}`,
      `--user=${db.user}`,
      '--single-transaction',
      '--routines',
      '--triggers',
      '--events',
      '--add-drop-table',
      `--result-file=${dumpFile}`,
      db.database,
    ],
    { env: { ...process.env, MYSQL_PWD: db.password }, encoding: 'utf8' },
  );

  if (dumpRes.status !== 0) {
    throw new Error(`mysqldump failed with exit code ${dumpRes.status}`);
  }

  const stat = fs.statSync(dumpFile);
  if (stat.size < 1024) {
    throw new Error(`Backup file appears incomplete (${stat.size} bytes).`);
  }

  const sql = fs.readFileSync(dumpFile, 'utf8');
  if (!sql.includes('Dump completed on')) {
    throw new Error('Backup file is missing mysqldump completion footer.');
  }

  const sha256 = crypto.createHash('sha256').update(sql).digest('hex');
  fs.writeFileSync(shaFile, `${sha256}  ${path.basename(dumpFile)}\n`, 'utf8');

  let restoreVerified = false;
  if (shouldVerifyRestore) {
    const verifyDb = `${db.database}_verify_${Date.now()}`;
    const env = { ...process.env, MYSQL_PWD: db.password };
    try {
      const createRes = spawnSync(
        mysqlBin,
        [`--host=${db.host}`, `--port=${db.port}`, `--user=${db.user}`, '-e', `CREATE DATABASE \`${verifyDb}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`],
        { env, encoding: 'utf8' },
      );
      if (createRes.status !== 0) throw new Error('Failed to create verification database');

      const loadRes = spawnSync(
        mysqlBin,
        [`--host=${db.host}`, `--port=${db.port}`, `--user=${db.user}`, verifyDb],
        { env, input: sql, encoding: 'utf8', maxBuffer: 50 * 1024 * 1024 },
      );
      if (loadRes.status !== 0) throw new Error('Failed to restore dump into verification database');
      restoreVerified = true;
    } finally {
      spawnSync(
        mysqlBin,
        [`--host=${db.host}`, `--port=${db.port}`, `--user=${db.user}`, '-e', `DROP DATABASE IF EXISTS \`${verifyDb}\`;`],
        { env, encoding: 'utf8' },
      );
    }
  }

  console.log(
    JSON.stringify({
      status: 'ok',
      database: db.database,
      backupFile: dumpFile,
      checksumFile: shaFile,
      sizeBytes: stat.size,
      sha256,
      restoreVerified,
      timestamp: new Date().toISOString(),
    }),
  );
}

try {
  main();
} catch (err) {
  console.error('BACKUP FAILED:', err instanceof Error ? err.message : String(err));
  process.exit(1);
}
