import { defineConfig } from 'drizzle-kit';
import { resolve } from 'node:path';

/**
 * Drizzle Kit configuration.
 *
 * The schema lives in the shared package so that the UI can type its API
 * payloads against exactly what the worker persists. Migrations and the
 * SQLite DB file live in the worker's storage/ directory (configurable via
 * MANDALORE_DB_PATH / MANDALORE_STORAGE_ROOT).
 */
const storageRoot =
  process.env.MANDALORE_STORAGE_ROOT ??
  resolve(new URL('../storage', import.meta.url).pathname);

const dbPath =
  process.env.MANDALORE_DB_PATH ?? resolve(storageRoot, 'mandalore.sqlite');

export default defineConfig({
  dialect: 'sqlite',
  schema: '../shared/src/schema.ts',
  out: './drizzle',
  dbCredentials: {
    url: `file:${dbPath}`,
  },
  strict: true,
  verbose: true,
  casing: 'snake_case',
});
