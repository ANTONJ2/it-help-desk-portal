/** Runs against the real ServiceNow instance and creates one labelled incident. */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { before, test } from 'node:test';
import { findTestCaller } from '../../scripts/lib/findTestCaller.js';
import { loadServiceNowSettings } from '../../src/config/servicenow.js';
import { createCommentApi, signComment } from '../../src/servicenow/commentApi.js';
import { createServiceNowClient } from '../../src/servicenow/client.js';
import { createIncidentApi } from '../../src/servicenow/incidentApi.js';
import { createUserApi } from '../../src/servicenow/userApi.js';
import { createLogger } from '../../src/utils/logger.js';

const SOMEONE_ELSE = 'b'.repeat(32);
const SCRIPT_TEXT = 'javascript:gs.getUserName()';
const submissionKey = randomUUID();
let caller;
let client;
let incidents;
let created;

before(async () => {
  caller = await findTestCaller(process.env.DATABASE_URL);
  client = createServiceNowClient({ ...loadServiceNowSettings(), logger: createLogger('silent') });
  incidents = createIncidentApi(client);
  created = await incidents.create(caller, {
    title: '[Portal live test] Safe to delete', description: SCRIPT_TEXT, category: 'software', urgency: '2', submissionKey,
  });
});

test('the created incident has the expected values', () => {
  assert.match(created.number, /^INC\d+$/);
  assert.equal(created.category.label, 'Software');
  assert.equal(created.description, SCRIPT_TEXT, 'The description must be saved exactly as typed');
  assert.equal(created.urgency.value, '2');
  assert.equal(created.status.label, 'New');
  assert.ok(Math.abs(Date.now() - created.createdAt) < 5 * 60 * 1000, `Created at ${created.createdAt.toISOString()}`);
});

test('search, status filter, sorting and paging work', async () => {
  const found = await incidents.list(caller, { search: 'portal live test', state: '1', pageSize: 1 });
  assert.equal(found.incidents[0].id, created.id);
  assert.ok(found.total >= 1);
  assert.equal((await incidents.list(caller, { search: created.number })).total, 1);
  assert.equal((await incidents.list(caller, { search: 'no ticket has this text' })).total, 0);
});

test('the incident can be found by its submission key', async () => {
  assert.equal((await incidents.findBySubmissionKey(caller, submissionKey)).id, created.id);
});

test('someone else cannot read it or comment on it', async () => {
  assert.equal(await incidents.findById(SOMEONE_ELSE, created.id), null);
  assert.equal(await incidents.addComment(SOMEONE_ELSE, created.id, 'Should not appear'), false);
});

test('the owner can add a comment and read it back', async () => {
  const comments = createCommentApi(client, loadServiceNowSettings().commentsPath);
  assert.equal(await incidents.addComment(caller, created.id, signComment('Test Employee', 'Automated test comment')), true);
  const [comment] = await comments.list(caller, created.id);
  assert.equal(comment.author, 'Test Employee');
  assert.equal(comment.text, 'Automated test comment');
  assert.ok(Math.abs(Date.now() - comment.createdAt) < 5 * 60 * 1000);
  await assert.rejects(comments.list(SOMEONE_ELSE, created.id), { code: 'not_found' });
});

test('the linked ServiceNow user exists and is active', async () => {
  assert.equal((await createUserApi(client).findById(caller)).isActive, true);
});
