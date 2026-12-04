import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, test } from 'node:test';
import { createServiceNowClient } from '../../src/servicenow/client.js';
import { createIncidentApi } from '../../src/servicenow/incidentApi.js';
import { createUserApi } from '../../src/servicenow/userApi.js';
import { createLogger } from '../../src/utils/logger.js';
import { startFakeServiceNow } from '../support/fakeServiceNow.js';

const ASHA = 'a'.repeat(32);
const BEN = 'b'.repeat(32);
const TICKET = { title: 'Broken laptop', description: 'It will not start', category: 'hardware', urgency: '2' };

describe('ServiceNow integration', () => {
  let fake;
  let client;
  let incidents;
  let log;

  before(async () => { fake = await startFakeServiceNow(); });
  after(() => fake.close());
  beforeEach(() => {
    fake.reset();
    log = '';
    client = createServiceNowClient({
      baseUrl: fake.url,
      username: 'portal',
      password: 'do-not-log',
      logger: createLogger('info', { write: (line) => { log += line; } }),
      timeoutMs: 300,
      retryDelayMs: 1,
    });
    incidents = createIncidentApi(client);
  });

  test('creates an incident for the employee using only allowed fields', async () => {
    const created = await incidents.create(ASHA, {
      ...TICKET, submissionKey: 'key-1', caller_id: BEN, assignment_group: 'x', state: '7',
    });
    assert.equal(created.callerId, ASHA);
    assert.equal(created.status.label, 'New');
    assert.deepEqual(fake.requests[0].body, {
      short_description: 'Broken laptop',
      description: 'It will not start',
      category: 'hardware',
      urgency: '2',
      caller_id: ASHA,
      correlation_id: 'key-1',
    });
  });

  test('lists, searches, sorts and pages only the employee\'s incidents', async () => {
    for (const title of ['Printer A', 'Mouse', 'Printer B']) fake.addIncident({ caller_id: ASHA, short_description: title });
    fake.addIncident({ caller_id: BEN, short_description: 'Printer C' });

    const all = await incidents.list(ASHA, { search: 'printer', sort: 'title', direction: 'asc' });
    assert.deepEqual(all.incidents.map((row) => row.title), ['Printer A', 'Printer B']);
    const second = await incidents.list(ASHA, { page: 2, pageSize: 2 });
    assert.equal(second.total, 3);
    assert.equal(second.incidents.length, 1);
  });

  test('returns an empty list when there are no incidents', async () => {
    assert.deepEqual(await incidents.list(ASHA), { incidents: [], total: 0 });
  });

  test('reads dates as UTC', async () => {
    const { sys_id } = fake.addIncident({ caller_id: ASHA });
    const incident = await incidents.findById(ASHA, sys_id);
    assert.equal(incident.createdAt.toISOString(), '2026-12-05T09:30:00.000Z');
  });

  test('another employee\'s incident cannot be read or changed', async () => {
    const { sys_id } = fake.addIncident({ caller_id: BEN });
    assert.equal(await incidents.findById(ASHA, sys_id), null);
    assert.equal(await incidents.addComment(ASHA, sys_id, 'Hello'), false);
    assert.equal(await incidents.findById(ASHA, 'x^NQactive=true'), null);
    assert.ok(fake.requests.every((request) => request.method === 'GET'));
  });

  test('refuses the response if ServiceNow ignores the filter', async () => {
    const row = (value) => ({ value, display_value: value });
    const other = { sys_id: row(BEN), number: row('INC1'), caller_id: row(BEN), sys_created_on: row('2026-12-05 09:30:00'), sys_updated_on: row('2026-12-05 09:30:00') };
    fake.planResponse({ body: JSON.stringify({ result: [other] }) });
    await assert.rejects(incidents.list(ASHA), { code: 'invalid_response' });
  });

  test('a comment changes only the comments field', async () => {
    const { sys_id } = fake.addIncident({ caller_id: ASHA });
    assert.equal(await incidents.addComment(ASHA, sys_id, 'Any news?'), true);
    assert.deepEqual(fake.requests.at(-1).body, { comments: 'Any news?' });
  });

  test('a closed ticket does not accept comments', async () => {
    const { sys_id } = fake.addIncident({ caller_id: ASHA, state: '7' });
    assert.equal(await incidents.addComment(ASHA, sys_id, 'Too late'), false);
  });

  test('never requests work notes', async () => {
    await incidents.list(ASHA);
    const { INCIDENT_FIELDS } = await import('../../src/servicenow/mappers.js');
    assert.doesNotMatch(INCIDENT_FIELDS, /work_notes|comments/);
  });

  for (const [status, code] of [[401, 'authentication'], [403, 'permission'], [429, 'rate_limited'], [400, 'rejected']]) {
    test(`status ${status} becomes "${code}" and is not retried`, async () => {
      fake.planResponse({ status });
      await assert.rejects(incidents.list(ASHA), { code, status: 503 });
      assert.equal(fake.requests.length, 1);
    });
  }

  test('a temporary failure while reading is retried once', async () => {
    fake.planResponse({ status: 500 });
    assert.equal((await incidents.list(ASHA)).total, 0);
    fake.planResponse({ status: 500 });
    fake.planResponse({ status: 500 });
    await assert.rejects(incidents.list(ASHA), { code: 'unavailable' });
    assert.equal(fake.requests.length, 4);
  });

  test('creating is never retried, and the ticket can be found afterwards', async () => {
    fake.planResponse({ hang: true, saveFirst: true });
    await assert.rejects(
      incidents.create(ASHA, { ...TICKET, submissionKey: 'key-2' }), { code: 'timeout', mayHaveSaved: true });
    assert.equal(fake.requests.length, 1);
    assert.equal((await incidents.findBySubmissionKey(ASHA, 'key-2')).title, 'Broken laptop');
    assert.equal(await incidents.findBySubmissionKey(BEN, 'key-2'), null);
  });

  test('a web page instead of JSON is an invalid response', async () => {
    fake.planResponse({ body: '<html>Instance is hibernating</html>' });
    await assert.rejects(incidents.list(ASHA), { code: 'invalid_response', mayHaveSaved: false });
  });

  test('an unreachable server is reported', async () => {
    const offline = createServiceNowClient({
      baseUrl: 'http://localhost:1', username: 'u', password: 'p', logger: createLogger('silent'), retryDelayMs: 1,
    });
    await assert.rejects(createIncidentApi(offline).list(ASHA), { code: 'unreachable' });
  });

  test('logs do not contain credentials or employees\' text', async () => {
    await incidents.create(ASHA, TICKET);
    await incidents.list(ASHA, { search: 'laptop' });
    assert.match(log, /ServiceNow request/);
    assert.doesNotMatch(log, /do-not-log|Basic|laptop/);
  });

  test('looks up a ServiceNow user', async () => {
    fake.users.push({ sys_id: ASHA, email: 'asha@example.com', active: 'true' });
    const users = createUserApi(client);
    assert.deepEqual(await users.findById(ASHA), { id: ASHA, email: 'asha@example.com', isActive: true });
    assert.equal(await users.findById(BEN), null);
  });
});
