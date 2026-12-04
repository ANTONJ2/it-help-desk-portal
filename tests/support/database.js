import assert from 'node:assert/strict';
import pg from 'pg';
import { migrate } from '../../src/db/migrate.js';

const databaseUrl = process.env.TEST_DATABASE_URL;

/** Pass this to describe() so database tests are skipped when not configured. */
export const databaseOptions = { skip: !databaseUrl && 'TEST_DATABASE_URL is not set' };

export async function openTestDatabase() {
  // Tests delete data, so refuse to touch any other database.
  assert.match(new URL(databaseUrl).pathname, /_test$/);
  await migrate({ databaseUrl, log: () => {} });
  return new pg.Pool({ connectionString: databaseUrl });
}
