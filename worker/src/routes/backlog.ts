import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { and, eq } from 'drizzle-orm';
import { nanoid } from 'nanoid';
import { schema, BacklogStatus, Priority } from '@mandalore/shared';
import { db } from '../db/client.js';

const CreateBacklogBody = z.object({
  title: z.string().min(1).max(256),
  description: z.string().default(''),
  priority: z
    .enum([Priority.low, Priority.normal, Priority.high, Priority.urgent])
    .default(Priority.normal),
  labels: z.array(z.string()).default([]),
});

const MoveBody = z.object({
  status: z.enum([
    BacklogStatus.inbox,
    BacklogStatus.specifying,
    BacklogStatus.spec_review,
    BacklogStatus.planning,
    BacklogStatus.plan_review,
    BacklogStatus.queued,
    BacklogStatus.running,
    BacklogStatus.review,
    BacklogStatus.done,
    BacklogStatus.failed,
    BacklogStatus.cancelled,
  ]),
});

export async function registerBacklogRoutes(app: FastifyInstance) {
  app.get('/api/projects/:projectId/backlog', async (req) => {
    const { projectId } = z.object({ projectId: z.string() }).parse(req.params);
    const rows = await db
      .select()
      .from(schema.backlogItems)
      .where(eq(schema.backlogItems.projectId, projectId));
    return rows;
  });

  app.post('/api/projects/:projectId/backlog', async (req, reply) => {
    const { projectId } = z.object({ projectId: z.string() }).parse(req.params);
    const parsed = CreateBacklogBody.safeParse(req.body);
    if (!parsed.success) {
      return reply
        .code(400)
        .send({ error: 'invalid body', issues: parsed.error.issues });
    }
    const id = `bi_${nanoid(10)}`;
    await db.insert(schema.backlogItems).values({
      id,
      projectId,
      title: parsed.data.title,
      description: parsed.data.description,
      priority: parsed.data.priority,
      labels: parsed.data.labels,
      status: BacklogStatus.inbox,
    });
    const row = await db
      .select()
      .from(schema.backlogItems)
      .where(
        and(
          eq(schema.backlogItems.id, id),
          eq(schema.backlogItems.projectId, projectId),
        ),
      )
      .get();
    return reply.code(201).send(row);
  });

  app.patch('/api/backlog/:id/status', async (req, reply) => {
    const { id } = z.object({ id: z.string() }).parse(req.params);
    const parsed = MoveBody.safeParse(req.body);
    if (!parsed.success) {
      return reply
        .code(400)
        .send({ error: 'invalid body', issues: parsed.error.issues });
    }
    await db
      .update(schema.backlogItems)
      .set({ status: parsed.data.status, updatedAt: new Date() })
      .where(eq(schema.backlogItems.id, id));
    const row = await db
      .select()
      .from(schema.backlogItems)
      .where(eq(schema.backlogItems.id, id))
      .get();
    if (!row) return reply.code(404).send({ error: 'backlog item not found' });
    return row;
  });
}
