import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { schema } from '@mandalore/shared';
import { DB_PATH, ensureStorageLayout } from '../config.js';

/**
 * Singleton SQLite + Drizzle client.
 *
 * We enable WAL journaling because the worker often writes from multiple
 * concurrent execution paths (queue consumers, gate runners, API handlers),
 * and WAL gives readers a consistent snapshot without blocking writers.
 */

ensureStorageLayout();

const sqlite = new Database(DB_PATH);

// Reliability + concurrency pragmas.
sqlite.pragma('journal_mode = WAL');
sqlite.pragma('synchronous = NORMAL');
sqlite.pragma('foreign_keys = ON');
sqlite.pragma('busy_timeout = 5000');

export const db = drizzle(sqlite, { schema });

export function closeDb(): void {
  sqlite.close();
}

export { sqlite as rawSqlite };
