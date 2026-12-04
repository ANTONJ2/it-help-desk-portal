import { randomUUID } from 'node:crypto';

/** Gives each request an ID and logs its outcome. */
export function requestLogger(logger) {
  return (req, res, next) => {
    const startedAt = performance.now();
    // Read the path now because routers can change it. It excludes the query
    // string, which may contain an employee's search text.
    const { method, path } = req;
    req.id = randomUUID();

    res.on('finish', () => {
      logger.info({
        requestId: req.id,
        method,
        path,
        status: res.statusCode,
        durationMs: Math.round(performance.now() - startedAt),
      }, 'Request completed');
    });

    next();
  };
}
