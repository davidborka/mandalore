import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { desc, eq } from 'drizzle-orm';
import { schema } from '@mandalore/shared';
import { db } from '../db/client.js';

/**
 * Read-only audit-log surface. The factory writes to `auditLog` from every
 * tool-call hook, blocked action, and secret access event; the UI uses this
 * endpoint to render the security dashboard.
 *
 * There is NO "delete audit entry" endpoint by design — audit log entries
 * are append-only and tamper-evident (see ARCHITECTURE.md §12).
 */
export async function registerSecurityRoutes(app: FastifyInstance) {
  app.get('/api/security/audit', async (req) => {
    const query = z
      .object({
        projectId: z.string().optional(),
        eventType: z.string().optional(),
        limit: z.coerce.number().int().positive().max(500).default(200),
      })
      .parse(req.query);

    const base = db
      .select()
      .from(schema.auditLog)
      .orderBy(desc(schema.auditLog.createdAt))
      .limit(query.limit);

    if (query.projectId)
      return await base.where(eq(schema.auditLog.projectId, query.projectId));
    return await base;
  });

  app.get('/api/security/secrets', async (req) => {
    const { projectId } = z
      .object({ projectId: z.string().optional() })
      .parse(req.query);
    const rows = projectId
      ? await db
          .select()
          .from(schema.secretRefs)
          .where(eq(schema.secretRefs.projectId, projectId))
      : await db.select().from(schema.secretRefs);
    // Never return the actual value — only the metadata. Values live in the OS keychain.
    return rows.map((r) => ({
      id: r.id,
      projectId: r.projectId,
      name: r.name,
      scope: r.scope,
      keychainService: r.keychainService,
      keychainAccount: r.keychainAccount,
      createdAt: r.createdAt,
      lastAccessedAt: r.lastAccessedAt,
    }));
  });
}
