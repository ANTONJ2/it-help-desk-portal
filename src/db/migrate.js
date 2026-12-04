import { fileURLToPath } from 'node:url';
import { runner } from 'node-pg-migrate';

const MIGRATIONS_DIR = fileURLToPath(new URL('../../migrations', import.meta.url));

/** Applies all pending migrations ("up") or undoes the latest one ("down"). */
export function migrate({ databaseUrl, direction = 'up', count, log = console.log }) {
  return runner({
    databaseUrl,
    direction,
    count: count ?? (direction === 'up' ? Infinity : 1),
    dir: MIGRATIONS_DIR,
    migrationsTable: 'schema_migrations',
    log,
  });
}
