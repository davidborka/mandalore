import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { resolve } from 'node:path';
import { db, closeDb } from './client.js';

/**
 * Apply all generated Drizzle migrations from ./drizzle/.
 * Called by `pnpm db:push` (via the root script) and by the worker on boot
 * in development mode for developer ergonomics.
 */

const migrationsFolder = resolve(
  new URL('../..', import.meta.url).pathname,
  'drizzle',
);

try {
  migrate(db, { migrationsFolder });
  console.log(`[migrate] applied migrations from ${migrationsFolder}`);
} catch (err) {
  console.error('[migrate] failed', err);
  process.exitCode = 1;
} finally {
  closeDb();
}
