import pino from 'pino';

/**
 * Keeps only known-safe error fields. Libraries attach extra objects to errors,
 * such as database connections or submitted form data, that must not be logged.
 */
function serializeError(err) {
  return { type: err.name, code: err.code, message: err.message, stack: err.stack };
}

/** Structured JSON logger. The redact list is a safety net for secrets. */
export function createLogger(level, destination) {
  return pino({
    level,
    serializers: { err: serializeError },
    redact: {
      paths: [
        'password', '*.password',
        'authorization', '*.authorization', '*.headers.authorization',
        'cookie', '*.cookie', '*.headers.cookie',
      ],
      censor: '[REDACTED]',
    },
  }, destination);
}
