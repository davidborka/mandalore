import Fastify from 'fastify';
import cors from '@fastify/cors';
import rateLimit from '@fastify/rate-limit';
import { Server as SocketServer } from 'socket.io';
import { logger } from './log.js';
import { WORKER_PORT } from './config.js';
import { registerProjectRoutes } from './routes/projects.js';
import { registerBacklogRoutes } from './routes/backlog.js';
import { registerRunRoutes } from './routes/runs.js';
import { registerWikiRoutes } from './routes/wiki.js';
import { registerSecurityRoutes } from './routes/security.js';

/**
 * Build (but do not start) the Fastify HTTP server.
 *
 * We separate build from listen so that tests can inject ephemeral server
 * instances and so the index entrypoint can graceful-shutdown cleanly.
 */
export async function buildServer() {
  const app = Fastify({
    logger,
    bodyLimit: 5 * 1024 * 1024, // 5 MB — specs/plans can be large markdown docs.
    trustProxy: false, // strictly local
  });

  // Only the Next.js dev server (port 3100) and the worker itself hit this API.
  await app.register(cors, {
    origin: [/^http:\/\/localhost:\d+$/, /^http:\/\/127\.0\.0\.1:\d+$/],
    credentials: true,
  });

  // Protect against accidental agent self-DOS (an agent looping on an API call).
  await app.register(rateLimit, {
    global: true,
    max: 300,
    timeWindow: '1 minute',
  });

  app.get('/api/health', async () => ({
    ok: true,
    version: '0.1.0',
    transport: 'subscription',
  }));

  await registerProjectRoutes(app);
  await registerBacklogRoutes(app);
  await registerRunRoutes(app);
  await registerWikiRoutes(app);
  await registerSecurityRoutes(app);

  return app;
}

/**
 * Start the HTTP + Socket.IO servers. Returns a `close()` for graceful
 * shutdown.
 */
export async function startServer() {
  const app = await buildServer();
  await app.listen({ host: '127.0.0.1', port: WORKER_PORT });

  // Attach Socket.IO to the same HTTP server so the UI gets live run events.
  const io = new SocketServer(app.server, {
    cors: { origin: true, credentials: true },
    path: '/ws',
    serveClient: false,
  });

  io.on('connection', (socket) => {
    logger.debug({ id: socket.id }, 'ws client connected');
    socket.on('disconnect', () =>
      logger.debug({ id: socket.id }, 'ws client disconnected'),
    );
  });

  return {
    app,
    io,
    close: async () => {
      io.close();
      await app.close();
    },
  };
}
