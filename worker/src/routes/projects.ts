import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { resolve } from 'node:path';
import { nanoid } from 'nanoid';
import { schema } from '@mandalore/shared';
import { db } from '../db/client.js';
import { PROJECTS_ROOT } from '../config.js';

const CreateProjectBody = z.object({
  name: z.string().min(1).max(128),
  slug: z
    .string()
    .min(1)
    .max(64)
    .regex(/^[a-z0-9][a-z0-9-]*$/, 'slug must be kebab-case'),
  githubRepo: z.string().optional(),
  /** Primary language hint; the factory auto-detects more after clone. */
  language: z.string().optional(),
  wikiScope: z.enum(['global', 'dedicated']).default('dedicated'),
  defaultBranch: z.string().default('main'),
});

export async function registerProjectRoutes(app: FastifyInstance) {
  app.get('/api/projects', async () => {
    // Return a thin list view; detail endpoint has the full record.
    const rows = await db.select().from(schema.projects);
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      slug: r.slug,
      githubRepo: r.githubRepo,
      defaultBranch: r.defaultBranch,
      language:
        Array.isArray(r.detectedLanguages) && r.detectedLanguages.length > 0
          ? r.detectedLanguages[0]
          : null,
      activeBacklogCount: 0, // filled in later by a joined aggregate
    }));
  });

  app.get('/api/projects/:id', async (req, reply) => {
    const { id } = z.object({ id: z.string() }).parse(req.params);
    const row = await db
      .select()
      .from(schema.projects)
      .where(eq(schema.projects.id, id))
      .get();
    if (!row) return reply.code(404).send({ error: 'project not found' });
    return row;
  });

  app.post('/api/projects', async (req, reply) => {
    const parsed = CreateProjectBody.safeParse(req.body);
    if (!parsed.success) {
      return reply
        .code(400)
        .send({ error: 'invalid body', issues: parsed.error.issues });
    }
    const id = `prj_${nanoid(10)}`;
    const repoPath = resolve(PROJECTS_ROOT, parsed.data.slug, 'main');
    // Insert with defaults pulled from the shared schema defaults where possible.
    await db.insert(schema.projects).values({
      id,
      name: parsed.data.name,
      slug: parsed.data.slug,
      repoPath,
      repoRemoteUrl: parsed.data.githubRepo ?? null,
      githubRepo: parsed.data.githubRepo
        ? extractOwnerRepo(parsed.data.githubRepo)
        : null,
      defaultBranch: parsed.data.defaultBranch,
      detectedLanguages: parsed.data.language ? [parsed.data.language] : null,
      wikiScope: parsed.data.wikiScope,
    });
    const row = await db
      .select()
      .from(schema.projects)
      .where(eq(schema.projects.id, id))
      .get();
    return reply.code(201).send(row);
  });
}

/**
 * Accept either `https://github.com/owner/repo(.git)` or `git@github.com:owner/repo(.git)`
 * and return `owner/repo` for storage in the denormalized `githubRepo` column.
 */
function extractOwnerRepo(url: string): string | null {
  const cleaned = url.trim().replace(/\.git$/i, '');
  const m = cleaned.match(/[:/]([^/:]+\/[^/:]+)$/);
  return m ? m[1]! : null;
}
