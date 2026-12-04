import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, test } from 'node:test';
import request from 'supertest';
import { createEmployeeRepository } from '../../src/repositories/employeeRepository.js';
import { createCommentApi } from '../../src/servicenow/commentApi.js';
import { createServiceNowClient } from '../../src/servicenow/client.js';
import { createIncidentApi } from '../../src/servicenow/incidentApi.js';
import { createLogger } from '../../src/utils/logger.js';
import { hashPassword } from '../../src/utils/passwords.js';
import { databaseOptions, openTestDatabase } from '../support/database.js';
import { startFakeServiceNow } from '../support/fakeServiceNow.js';
import { buildApp, hiddenField, tokenFrom } from '../support/testApp.js';

const ASHA = 'a'.repeat(32);
const BEN = 'b'.repeat(32);
const EMAIL = 'asha@example.com';
const PASSWORD = 'correct horse battery';
const TICKET = { title: 'Broken laptop', description: 'It will not start today', category: 'hardware', urgency: '2' };

describe('tickets', databaseOptions, () => {
  let db;
  let fake;
  let passwordHash;
  let browser;

  before(async () => {
    db = await openTestDatabase();
    fake = await startFakeServiceNow();
    passwordHash = await hashPassword(PASSWORD);
  });
  after(async () => {
    await fake?.close();
    await db?.end();
  });

  beforeEach(async () => {
    fake.reset();
    await db.query('TRUNCATE employees, session CASCADE');
    await createEmployeeRepository(db).save({
      name: 'Asha Rao', email: EMAIL, passwordHash, servicenowSysId: ASHA, isActive: true,
    });
    const client = createServiceNowClient({
      baseUrl: fake.url, username: 'u', password: 'p', logger: createLogger('silent'), timeoutMs: 300, retryDelayMs: 1,
    });
    browser = request.agent(buildApp(db, createIncidentApi(client), createCommentApi(client, '/api/1/helpdesk_portal')));
    const page = await browser.get('/login');
    await browser.post('/login').type('form').send({ _csrf: tokenFrom(page.text), email: EMAIL, password: PASSWORD });
  });

  async function openForm() {
    const { text } = await browser.get('/tickets/new').expect(200);
    return { _csrf: tokenFrom(text), submissionKey: hiddenField(text, 'submissionKey'), ...TICKET };
  }
  const submit = (form) => browser.post('/tickets').type('form').send(form);

  test('creates a ticket for the signed-in employee and confirms its number once', async () => {
    const res = await submit({ ...await openForm(), caller_id: BEN, callerId: BEN, state: '7' }).expect(303);
    assert.equal(res.headers.location, `/tickets/${fake.incidents[0].sys_id}`);
    assert.equal(fake.incidents.length, 1);
    assert.equal(fake.incidents[0].caller_id, ASHA);
    assert.equal(fake.incidents[0].state, '1');
    assert.match((await browser.get(res.headers.location)).text, /Ticket INC0000001 has been created/);
    assert.doesNotMatch((await browser.get(res.headers.location)).text, /has been created/);
  });

  test('submitting the same form twice at once creates one ticket', async () => {
    const form = await openForm();
    const results = await Promise.all([submit(form), submit(form)]);
    assert.deepEqual(results.map((res) => res.status), [303, 303]);
    assert.equal(fake.incidents.length, 1);
  });

  test('a ticket saved just before a timeout is still confirmed', async () => {
    const form = await openForm();
    fake.planResponse({ hang: true, saveFirst: true });
    await submit(form).expect(303);
    assert.equal(fake.incidents.length, 1);
  });

  test('invalid forms explain the problem and keep the text', async () => {
    const res = await submit({ ...await openForm(), title: 'Hey', category: 'other', urgency: '9' }).expect(422);
    assert.match(res.text, /Enter a title between/);
    assert.match(res.text, /Choose a category/);
    assert.match(res.text, /It will not start today/);
    assert.equal(fake.incidents.length, 0);
  });

  test('a ServiceNow refusal keeps the text and shows no internal details', async () => {
    const form = await openForm();
    fake.planResponse({ status: 403 });
    const res = await submit(form).expect(503);
    assert.match(res.text, /Your ticket was not created/);
    assert.match(res.text, /Broken laptop/);
    assert.doesNotMatch(res.text, /status 403|permission/);
    assert.notEqual(hiddenField(res.text, 'submissionKey'), form.submissionKey);
  });

  test('creating a ticket needs a CSRF token and a signed-in employee', async () => {
    await submit({ ...await openForm(), _csrf: 'wrong' }).expect(403);
    await request(buildApp(db)).get('/tickets/new').expect(303);
    assert.equal(fake.incidents.length, 0);
  });

  test('My tickets shows only the employee\'s tickets and escapes their text', async () => {
    fake.addIncident({ caller_id: ASHA, short_description: '<script>alert(1)</script>', state: '42' });
    fake.addIncident({ caller_id: BEN, short_description: 'Secret ticket' });
    const { text } = await browser.get('/tickets').expect(200);
    assert.match(text, /&lt;script&gt;alert/);
    assert.match(text, /badge-unknown/);
    assert.doesNotMatch(text, /Secret ticket/);
  });

  test('search, status, sorting and pages work together', async () => {
    for (let i = 1; i <= 12; i += 1) fake.addIncident({ caller_id: ASHA, short_description: `Printer ${i}`, state: '2' });
    fake.addIncident({ caller_id: ASHA, short_description: 'Printer new', state: '1' });
    const { text } = await browser.get('/tickets?search=printer&status=2&sort=number&direction=asc&page=2').expect(200);
    assert.match(text, /Page 2 of 2 \(12 tickets\)/);
    assert.match(text, /Printer 11/);
    assert.doesNotMatch(text, /Printer new/);
    assert.match(text, /search=printer&amp;status=2&amp;sort=number&amp;direction=asc&amp;page=1/);
    const beyond = await browser.get('/tickets?page=9').expect(303);
    assert.match(beyond.headers.location, /page=2/);
  });

  test('a search that could change the query is refused before reaching ServiceNow', async () => {
    const before = fake.requests.length;
    const res = await browser.get('/tickets').query({ search: 'x^NQactive=true' }).expect(400);
    assert.match(res.text, /not allowed/);
    assert.equal(fake.requests.length, before);
  });

  test('empty lists show a helpful message', async () => {
    assert.match((await browser.get('/tickets')).text, /No tickets yet/);
    assert.match((await browser.get('/tickets?search=nothing')).text, /No matching tickets/);
    assert.match((await browser.get('/dashboard')).text, /You have not raised any tickets yet/);
  });

  test('the dashboard counts tickets by status', async () => {
    for (const state of ['1', '2', '2', '3', '6', '7', '8']) fake.addIncident({ caller_id: ASHA, state });
    const { text } = await browser.get('/dashboard').expect(200);
    assert.deepEqual([...text.matchAll(/<dd>(\d+)<\/dd>/g)].map((match) => match[1]), ['7', '4', '2', '2']);
  });

  async function openTicket(values = {}) {
    const incident = fake.addIncident({ caller_id: ASHA, short_description: 'Printer', description: 'Out of ink', ...values });
    const url = `/tickets/${incident.sys_id}`;
    const { text } = await browser.get(url).expect(200);
    const send = (form) => browser.post(`${url}/comments`).type('form')
      .send({ _csrf: tokenFrom(text), submissionKey: hiddenField(text, 'submissionKey'), ...form });
    return { incident, url, text, send };
  }

  test('a ticket shows its details and escaped comments', async () => {
    const journal = [{ text: '<img src=x>', created: '2026-12-05 10:00:00', author: 'Sam Agent', from_portal: false }];
    const { text } = await openTicket({ journal, work_notes: 'SECRET' });
    assert.match(text, /Out of ink/);
    assert.match(text, /Sam Agent/);
    assert.match(text, /&lt;img src=x&gt;/);
    assert.doesNotMatch(text, /SECRET/);
  });

  test('another employee\'s ticket looks like a missing page and cannot be changed', async () => {
    const { send } = await openTicket();
    const other = fake.addIncident({ caller_id: BEN, short_description: 'Secret ticket' });
    const own = await openTicket();
    for (const id of [other.sys_id, 'f'.repeat(32), 'not-an-id', 'x%5ENQactive=true']) {
      assert.doesNotMatch((await browser.get(`/tickets/${id}`).expect(404)).text, /Secret/);
      await browser.post(`/tickets/${id}/comments`).type('form').send({
        _csrf: tokenFrom(own.text), submissionKey: crypto.randomUUID(), comment: 'Hello',
      }).expect(404);
    }
    assert.equal(other.journal.length, 0);
    await send({ comment: 'Mine' }).expect(303);
  });

  test('a comment is added once, with the employee\'s name', async () => {
    const { incident, url, send } = await openTicket();
    await send({ comment: 'Any news?', state: '7', short_description: 'Changed' }).expect(303);
    await send({ comment: 'Any news?' }).expect(303);
    assert.deepEqual(incident.journal.map((entry) => entry.text), ['[Portal] Asha Rao\nAny news?']);
    assert.equal(incident.short_description, 'Printer');
    assert.match((await browser.get(url)).text, /Any news\?/);
  });

  test('empty, oversized and forged comments are rejected', async () => {
    const { incident, send } = await openTicket();
    await send({ comment: '   ' }).expect(422);
    await send({ comment: 'x'.repeat(2001) }).expect(422);
    await send({ comment: 'Hello', _csrf: 'wrong' }).expect(403);
    assert.equal(incident.journal.length, 0);
  });

  test('closed tickets have no comment form', async () => {
    const incident = fake.addIncident({ caller_id: ASHA, state: '7' });
    const { text } = await browser.get(`/tickets/${incident.sys_id}`);
    assert.match(text, /This ticket is closed/);
    assert.doesNotMatch(text, /Add a comment/);
  });

  test('a failed comment keeps the text and says whether it may have been saved', async () => {
    const { url, text } = await openTicket();
    const form = () => ({ _csrf: tokenFrom(text), submissionKey: crypto.randomUUID(), comment: 'Keep this text' });
    const post = () => browser.post(`${url}/comments`).type('form').send(form());

    fake.planResponse({ status: 403 });
    assert.match((await post().expect(503)).text, /was not added[\s\S]*Keep this text/);

    fake.planResponse({ pass: true }); // The ownership check works, then the update times out.
    fake.planResponse({ hang: true });
    assert.match((await post().expect(503)).text, /could not confirm[\s\S]*Keep this text/);
  });

  test('pages still open with a message when ServiceNow is down', async () => {
    for (const path of ['/dashboard', '/tickets']) {
      fake.planResponse({ status: 500 });
      fake.planResponse({ status: 500 });
      const res = await browser.get(path).expect(503);
      assert.match(res.text, /ticketing system is not responding/);
      assert.match(res.text, /Sign out/);
    }
  });
});
