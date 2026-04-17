import { and, eq, isNull } from 'drizzle-orm';
import { secretRefs, type NewSecretRef, type SecretRef } from '@mandalore/shared';
import { db } from '../db/client.js';
import { log } from '../log.js';
import { audit } from '../audit/logger.js';
import { IdPrefix, newId } from '../ids.js';

/**
 * Secret vault — thin wrapper around the OS keychain.
 *
 * Mandalore *never* stores secret values in SQLite. The `secret_refs` table
 * only holds metadata (name, keychain key, description, rotation clock).
 * Actual secret bytes live in the OS keychain via `keytar`:
 *   - macOS: Keychain
 *   - Linux: libsecret / gnome-keyring / KWallet
 *   - Windows: Credential Vault
 *
 * Why this matters (ADR-002, ARCHITECTURE.md §12):
 *   - A stolen SQLite file does not leak any secrets.
 *   - Rotating a secret = one keychain write + metadata bump, no DB migration.
 *   - The audit log records secret ACCESSES (by name) but never values.
 *
 * IMPORTANT: `keytar` is a native module. It must be installed and available
 * at runtime on the host. In CI / headless environments without a keychain,
 * operators can set `MANDALORE_VAULT_BACKEND=memory` to fall back to an
 * in-memory backend (suitable for tests only).
 */

const KEYCHAIN_SERVICE = 'mandalore';

interface VaultBackend {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  delete(key: string): Promise<boolean>;
}

/** keytar-backed production backend. */
class KeytarBackend implements VaultBackend {
  private keytarPromise: Promise<typeof import('keytar')> | null = null;

  private async keytar() {
    if (!this.keytarPromise) {
      // Dynamic import so a missing native module doesn't crash boot if the
      // operator chose the memory backend.
      this.keytarPromise = import('keytar');
    }
    return this.keytarPromise;
  }

  async get(key: string): Promise<string | null> {
    const kt = await this.keytar();
    return kt.getPassword(KEYCHAIN_SERVICE, key);
  }

  async set(key: string, value: string): Promise<void> {
    const kt = await this.keytar();
    await kt.setPassword(KEYCHAIN_SERVICE, key, value);
  }

  async delete(key: string): Promise<boolean> {
    const kt = await this.keytar();
    return kt.deletePassword(KEYCHAIN_SERVICE, key);
  }
}

/** In-memory backend for tests / CI. NEVER use in production. */
class MemoryBackend implements VaultBackend {
  private readonly store = new Map<string, string>();

  async get(key: string): Promise<string | null> {
    return this.store.get(key) ?? null;
  }

  async set(key: string, value: string): Promise<void> {
    this.store.set(key, value);
  }

  async delete(key: string): Promise<boolean> {
    return this.store.delete(key);
  }
}

const backend: VaultBackend =
  process.env.MANDALORE_VAULT_BACKEND === 'memory'
    ? new MemoryBackend()
    : new KeytarBackend();

/** Project-scope qualifier: null = global secret; a project id otherwise. */
export type ProjectScope = string | null;

/** Key-in-keychain format. Stable — don't change without a migration. */
function keychainKey(scope: ProjectScope, name: string): string {
  const prefix = scope ? `project:${scope}` : 'global';
  return `${prefix}:${name}`;
}

export interface StoredSecretMeta {
  id: string;
  projectId: ProjectScope;
  name: string;
  description: string | null;
  lastAccessedAt: Date | null;
  lastRotatedAt: Date | null;
  rotationPeriodDays: number | null;
  staleForDays: number | null;
}

function rowToMeta(row: SecretRef): StoredSecretMeta {
  const now = Date.now();
  const rotatedAt = row.lastRotatedAt?.getTime() ?? null;
  const staleForDays =
    rotatedAt == null ? null : Math.floor((now - rotatedAt) / 86_400_000);
  return {
    id: row.id,
    projectId: row.projectId ?? null,
    name: row.name,
    description: row.description,
    lastAccessedAt: row.lastAccessedAt,
    lastRotatedAt: row.lastRotatedAt,
    rotationPeriodDays: row.rotationPeriodDays,
    staleForDays,
  };
}

/** List secret metadata (names only; never values). */
export function listSecrets(scope: ProjectScope = null): StoredSecretMeta[] {
  const rows = db
    .select()
    .from(secretRefs)
    .where(scope == null ? isNull(secretRefs.projectId) : eq(secretRefs.projectId, scope))
    .all();
  return rows.map(rowToMeta);
}

/** Fetch metadata (or null) for one secret. Never triggers a vault read. */
export function getSecretMeta(
  name: string,
  scope: ProjectScope = null,
): StoredSecretMeta | null {
  const rows = db
    .select()
    .from(secretRefs)
    .where(
      and(
        eq(secretRefs.name, name),
        scope == null ? isNull(secretRefs.projectId) : eq(secretRefs.projectId, scope),
      ),
    )
    .all();
  return rows[0] ? rowToMeta(rows[0]) : null;
}

/**
 * Store (or rotate) a secret. Writes the value into the OS keychain, then
 * upserts the metadata row. The value is NEVER logged or audited — only the
 * name + purpose appear in audit entries.
 */
export async function putSecret(params: {
  name: string;
  value: string;
  scope?: ProjectScope;
  description?: string;
  rotationPeriodDays?: number;
  purpose?: string;
}): Promise<StoredSecretMeta> {
  const scope = params.scope ?? null;
  const key = keychainKey(scope, params.name);

  // 1) Write to keychain first. If this fails, we don't touch the DB.
  await backend.set(key, params.value);

  // 2) Upsert metadata row.
  const existing = getSecretMeta(params.name, scope);
  const now = new Date();
  let row: SecretRef;
  if (existing) {
    db.update(secretRefs)
      .set({
        description: params.description ?? null,
        rotationPeriodDays: params.rotationPeriodDays ?? 90,
        lastRotatedAt: now,
        updatedAt: now,
      })
      .where(eq(secretRefs.id, existing.id))
      .run();
    row = db
      .select()
      .from(secretRefs)
      .where(eq(secretRefs.id, existing.id))
      .all()[0]!;
  } else {
    const id = newId(IdPrefix.secret);
    const nr: NewSecretRef = {
      id,
      projectId: scope,
      name: params.name,
      keychainKey: key,
      description: params.description ?? null,
      rotationPeriodDays: params.rotationPeriodDays ?? 90,
      lastRotatedAt: now,
    };
    db.insert(secretRefs).values(nr).run();
    row = db.select().from(secretRefs).where(eq(secretRefs.id, id)).all()[0]!;
  }

  await audit
    .secretAccess({
      projectId: scope ?? undefined,
      secretName: params.name,
      purpose: params.purpose ?? (existing ? 'rotate' : 'create'),
    })
    .catch((err) => log.error({ err }, 'vault.audit_put_failed'));

  return rowToMeta(row);
}

/**
 * Fetch a secret value for use by the factory (gate runner, git remote auth,
 * etc.). Touches `last_accessed_at` and writes a `secret_access` audit row.
 *
 * Callers MUST NOT put the returned value into logs, stderr, audit details,
 * or the tool-call transcript. The contract is: this function hands back a
 * string, the caller uses it immediately and lets it go out of scope.
 */
export async function readSecret(params: {
  name: string;
  scope?: ProjectScope;
  purpose: string; // human-readable, goes into the audit log
  runId?: string;
}): Promise<string | null> {
  const scope = params.scope ?? null;
  const meta = getSecretMeta(params.name, scope);
  if (!meta) {
    log.warn({ name: params.name, scope }, 'vault.read_unknown_secret');
    return null;
  }
  const key = keychainKey(scope, params.name);
  const value = await backend.get(key);
  if (value == null) {
    log.error({ name: params.name, scope }, 'vault.missing_keychain_entry');
    return null;
  }

  // Bump last_accessed_at + audit. Fire-and-forget to avoid adding
  // latency to hot-path secret reads; the log write itself is cheap.
  try {
    db.update(secretRefs)
      .set({ lastAccessedAt: new Date() })
      .where(eq(secretRefs.id, meta.id))
      .run();
  } catch (err) {
    log.warn({ err, name: params.name }, 'vault.touch_last_access_failed');
  }
  audit
    .secretAccess({
      projectId: scope ?? undefined,
      runId: params.runId,
      secretName: params.name,
      purpose: params.purpose,
    })
    .catch((err) => log.error({ err }, 'vault.audit_read_failed'));

  return value;
}

/** Remove a secret from both the keychain and the metadata table. */
export async function deleteSecret(params: {
  name: string;
  scope?: ProjectScope;
  purpose?: string;
}): Promise<boolean> {
  const scope = params.scope ?? null;
  const meta = getSecretMeta(params.name, scope);
  if (!meta) return false;
  const key = keychainKey(scope, params.name);

  await backend.delete(key);
  db.delete(secretRefs).where(eq(secretRefs.id, meta.id)).run();
  await audit
    .secretAccess({
      projectId: scope ?? undefined,
      secretName: params.name,
      purpose: params.purpose ?? 'delete',
    })
    .catch((err) => log.error({ err }, 'vault.audit_delete_failed'));
  return true;
}

/**
 * Return the list of secrets whose rotation window has elapsed. The Kaizen
 * scheduler and the Security page both read this to nag the operator.
 */
export function overdueForRotation(scope: ProjectScope = null): StoredSecretMeta[] {
  return listSecrets(scope).filter((s) => {
    if (!s.rotationPeriodDays) return false;
    if (s.staleForDays == null) return true; // never rotated
    return s.staleForDays >= s.rotationPeriodDays;
  });
}
