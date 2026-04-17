import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { desc, eq } from 'drizzle-orm';
import { schema } from '@mandalore/shared';
import { db } from '../db/client.js';

export async function registerRunRoutes(app: FastifyInstance) {
  app.get('/api/runs', async (req) => {
    const query = z
      .object({ projectId: z.string().optional() })
      .parse(req.query);
    const base = db
      .select()
      .from(schema.runs)
      .orderBy(desc(schema.runs.startedAt));
    if (!query.projectId) return await base.limit(100);
    return await base.where(eq(schema.runs.projectId, query.projectId)).limit(100);
  });

  app.get('/api/runs/:id', async (req, reply) => {
    const { id } = z.object({ id: z.string() }).parse(req.params);
    const row = await db
      .select()
      .from(schema.runs)
      .where(eq(schema.runs.id, id))
      .get();
    if (!row) return reply.code(404).send({ error: 'run not found' });

    const gates = await db
      .select()
      .from(schema.gateResults)
      .where(eq(schema.gateResults.runId, id));
    const artifacts = await db
      .select()
      .from(schema.artifacts)
      .where(eq(schema.artifacts.runId, id));
    return { ...row, gates, artifacts };
  });
}
