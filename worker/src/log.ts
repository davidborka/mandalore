import pino from 'pino';

/**
 * Structured logger. Pretty-printed in dev; JSON in prod. All factory
 * subsystems should import from here so we get a single correlation-id
 * pattern and consistent output.
 */
export const logger = pino({
  level: process.env.MANDALORE_LOG_LEVEL ?? 'info',
  transport:
    process.env.NODE_ENV === 'production'
      ? undefined
      : {
          target: 'pino-pretty',
          options: {
            colorize: true,
            translateTime: 'SYS:HH:MM:ss.l',
            ignore: 'pid,hostname',
          },
        },
  base: {
    service: 'factory-worker',
  },
});

export type Logger = typeof logger;

/**
 * Short alias — most subsystems import `log` rather than `logger`. They're
 * the same pino instance; this just keeps call sites terse.
 */
export const log = logger;
