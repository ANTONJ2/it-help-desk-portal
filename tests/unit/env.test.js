import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadConfig } from '../../src/config/env.js';

const SESSION_SECRET = 's'.repeat(32);
const DATABASE_URL = 'postgres://user:secret-value@localhost:5432/portal';

test('uses safe defaults when only the required values are set', () => {
  const config = loadConfig({ DATABASE_URL, SESSION_SECRET });
  assert.equal(config.port, 3000);
  assert.equal(config.nodeEnv, 'development');
  assert.equal(config.isProduction, false);
  assert.equal(config.trustProxyHops, 0);
});

test('reports every problem at once', () => {
  assert.throws(
    () => loadConfig({ NODE_ENV: 'prod', PORT: 'abc', LOG_LEVEL: 'loud' }),
    /NODE_ENV[\s\S]*PORT[\s\S]*LOG_LEVEL[\s\S]*DATABASE_URL[\s\S]*SESSION_SECRET/,
  );
});

test('does not print secrets in error messages', () => {
  assert.throws(
    () => loadConfig({ DATABASE_URL: 'mysql://user:secret-value@localhost/x', SESSION_SECRET: 'secret-value' }),
    (err) => !err.message.includes('secret-value'),
  );
});
