import 'dotenv/config';
import { startServer } from './server.js';
import { logger } from './log.js';
import { ensureStorageLayout, WORKER_PORT } from './config.js';
import { closeDb } from './db/client.js';

/**
 * Worker entry point.
 *
 * The worker is the "brain" of the factory: it hosts the HTTP + WS API the
 * Next.js UI talks to, owns the SQLite database, runs the Inngest durable
 * workflow, dispatches to Claude Code CLI (Max subscription) and to the
 * local LiteLLM+Ollama router, and manages git worktrees for parallel
 * autonomous runs.
 *
 * All long-running subsystems (queue consumers, watchdogs, Inngest functions)
 * hang off the startServer() return value so we can shut them down together.
 */

async function main() {
  ensureStorageLayout();
  const { close } = await startServer();
  logger.info(
    { port: WORKER_PORT },
    'Mandalore worker listening (local-only)',
  );

  // Graceful shutdown — important because BullMQ workers + SQLite WAL both
  // need a chance to finish their current operation.
  const shutdown = async (signal: string) => {
    logger.info({ signal }, 'shutting down');
    try {
      await close();
      closeDb();
    } catch (err) {
      logger.error({ err }, 'error during shutdown');
    }
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

main().catch((err) => {
  // Use console here — logger may have failed to initialize.
  console.error('[fatal] worker failed to start', err);
  process.exit(1);
});
