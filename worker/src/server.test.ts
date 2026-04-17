import { describe, it, expect, afterAll } from 'vitest';
import { buildServer } from './server.js';

/**
 * Smoke test — the server boots, migrations haven't been required yet because
 * we only hit the no-DB `/api/health` route. This test exists mostly to catch
 * regressions in the plugin registration order and shared-package imports.
 */
describe('worker server boot', () => {
  let closeFn: (() => Promise<void>) | null = null;

  afterAll(async () => {
    if (closeFn) await closeFn();
  });

  it('responds to /api/health', async () => {
    const app = await buildServer();
    closeFn = () => app.close();

    const res = await app.inject({ method: 'GET', url: '/api/health' });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { ok: boolean; transport: string };
    expect(body.ok).toBe(true);
    expect(body.transport).toBe('subscription');
  });
});
