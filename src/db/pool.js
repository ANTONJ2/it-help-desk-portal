import pg from 'pg';

/** Creates the shared set of reusable PostgreSQL connections. */
export function createPool(databaseUrl, logger) {
  const pool = new pg.Pool({
    connectionString: databaseUrl,
    max: 10,
    connectionTimeoutMillis: 5000,
  });

  // Without this listener, losing an idle connection would crash the app.
  pool.on('error', (err) => logger.error({ err }, 'Idle database connection failed'));

  return pool;
}
