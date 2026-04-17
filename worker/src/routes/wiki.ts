import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { and, eq, like, or } from 'drizzle-orm';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { schema } from '@mandalore/shared';
import { db } from '../db/client.js';
import { WIKI_ROOT } from '../config.js';

/**
 * Wiki read API — returns a tree of pages and their raw markdown content.
 * Writes go through the PostMerge Wiki Writer agent, not here; this API is
 * intentionally read-only from the UI's perspective.
 */
export async function registerWikiRoutes(app: FastifyInstance) {
  app.get('/api/wiki/pages', async (req) => {
    const query = z
      .object({
        scope: z.enum(['global', 'dedicated']).optional(),
        projectId: z.string().optional(),
        q: z.string().optional(),
      })
      .parse(req.query);

    const filters = [];
    if (query.scope) filters.push(eq(schema.wikiPages.scope, query.scope));
    if (query.projectId)
      filters.push(eq(schema.wikiPages.projectId, query.projectId));
    if (query.q) {
      filters.push(
        or(
          like(schema.wikiPages.title, `%${query.q}%`),
          like(schema.wikiPages.slug, `%${query.q}%`),
        )!,
      );
    }

    const rows =
      filters.length === 0
        ? await db.select().from(schema.wikiPages)
        : await db
            .select()
            .from(schema.wikiPages)
            .where(
              filters.length === 1 ? filters[0] : and(...filters),
            );
    return rows;
  });

  app.get('/api/wiki/pages/:id', async (req, reply) => {
    const { id } = z.object({ id: z.string() }).parse(req.params);
    const row = await db
      .select()
      .from(schema.wikiPages)
      .where(eq(schema.wikiPages.id, id))
      .get();
    if (!row) return reply.code(404).send({ error: 'page not found' });

    // Stream the markdown from disk so we don't duplicate content in the DB.
    // The filePath is project-wiki-relative.
    const abs = resolve(WIKI_ROOT, row.filePath);
    try {
      const markdown = await readFile(abs, 'utf8');
      return { ...row, markdown };
    } catch (err) {
      app.log.warn({ err, abs }, 'wiki page file missing');
      return { ...row, markdown: '', missing: true };
    }
  });
}
