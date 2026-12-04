import assert from 'node:assert/strict';
import { test } from 'node:test';
import request from 'supertest';
import { buildApp } from '../support/testApp.js';

const app = buildApp({ query: async () => ({ rows: [] }) });

test('sign-in page renders with security headers', async () => {
  const res = await request(app).get('/login').expect(200);
  assert.match(res.text, /IT Help Desk/);
  assert.match(res.headers['content-security-policy'], /script-src 'self'/);
  assert.equal(res.headers['x-powered-by'], undefined);
});

test('health check reports a working database', async () => {
  await request(app).get('/health').expect(200, { status: 'ok' });
});

test('health check hides the reason for a database failure', async () => {
  const broken = buildApp({ query: async () => { throw new Error('password authentication failed'); } });
  await request(broken).get('/health').expect(503, { status: 'unavailable' });
});

test('unknown pages return a friendly 404', async () => {
  const res = await request(app).get('/missing').expect(404);
  assert.match(res.text, /Page not found/);
});

test('oversized forms are rejected without internal details', async () => {
  const res = await request(app).post('/login').type('form')
    .send({ text: 'x'.repeat(30_000) }).expect(413);
  assert.match(res.text, /Request too large/);
  assert.doesNotMatch(res.text, /PayloadTooLarge|node_modules/);
});
