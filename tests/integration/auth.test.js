import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, test } from 'node:test';
import request from 'supertest';
import { createEmployeeRepository } from '../../src/repositories/employeeRepository.js';
import { hashPassword } from '../../src/utils/passwords.js';
import { databaseOptions, openTestDatabase } from '../support/database.js';
import { buildApp, tokenFrom } from '../support/testApp.js';

const EMAIL = 'asha@example.com';
const PASSWORD = 'correct horse battery';

describe('employee sign-in', databaseOptions, () => {
  let db;
  let passwordHash;
  let browser; // Keeps cookies between requests, like a real browser.

  before(async () => {
    db = await openTestDatabase();
    passwordHash = await hashPassword(PASSWORD);
  });
  after(() => db?.end());

  const saveEmployee = (changes = {}) => createEmployeeRepository(db).save({
    name: 'Asha <b>Rao</b>', email: EMAIL, passwordHash, servicenowSysId: 'a'.repeat(32), isActive: true, ...changes,
  });

  beforeEach(async () => {
    await db.query('TRUNCATE employees, session CASCADE');
    await saveEmployee();
    browser = request.agent(buildApp(db));
  });

  async function signIn({ email = EMAIL, password = PASSWORD } = {}) {
    const page = await browser.get('/login');
    return browser.post('/login').type('form').send({ _csrf: tokenFrom(page.text), email, password });
  }
  const isSignedIn = async () => (await browser.get('/dashboard')).status === 200;

  test('a valid employee reaches the dashboard, and their name is escaped', async () => {
    const res = await signIn({ email: 'ASHA@example.com' });
    assert.equal(res.status, 303);
    assert.equal(res.headers.location, '/dashboard');
    const page = await browser.get('/dashboard').expect(200);
    assert.match(page.text, /Asha &lt;b&gt;Rao/);
    assert.equal(page.headers['cache-control'], 'no-store');
  });

  test('wrong password, unknown email and inactive account look the same', async () => {
    const wrong = await signIn({ password: 'incorrect password' });
    const unknown = await signIn({ email: 'nobody@example.com' });
    await saveEmployee({ isActive: false });
    const inactive = await signIn();
    for (const res of [wrong, unknown, inactive]) {
      assert.equal(res.status, 401);
      assert.match(res.text, /The email or password is incorrect/);
    }
    assert.equal(await isSignedIn(), false);
  });

  test('SQL injection and repeated fields do not sign anyone in', async () => {
    assert.equal((await signIn({ email: "' OR 1=1 --" })).status, 401);
    assert.equal((await signIn({ email: `${EMAIL}' OR '1'='1` })).status, 401);
    assert.equal((await signIn({ password: [PASSWORD, PASSWORD] })).status, 401);
    assert.equal((await signIn({ email: [EMAIL, EMAIL] })).status, 401);
  });

  test('signed-out visitors are sent to the sign-in page', async () => {
    const res = await browser.get('/dashboard').expect(303);
    assert.equal(res.headers.location, '/login');
  });

  test('forms without a valid CSRF token are rejected', async () => {
    await browser.get('/login');
    await browser.post('/login').type('form').send({ email: EMAIL, password: PASSWORD }).expect(403);
    await signIn();
    await browser.post('/logout').expect(403);
    assert.equal(await isSignedIn(), true);
  });

  test('signing in changes the session ID', async () => {
    const cookie = (res) => res.headers['set-cookie'][0].split(';')[0];
    const page = await browser.get('/login');
    const res = await browser.post('/login').type('form')
      .send({ _csrf: tokenFrom(page.text), email: EMAIL, password: PASSWORD });
    assert.notEqual(cookie(page), cookie(res));
    assert.match(res.headers['set-cookie'][0], /HttpOnly; SameSite=Lax/);
  });

  test('signing out ends the session on the server', async () => {
    await signIn();
    const page = await browser.get('/dashboard');
    await browser.post('/logout').type('form').send({ _csrf: tokenFrom(page.text) }).expect(303);
    const { rows } = await db.query("SELECT 1 FROM session WHERE sess->>'employeeId' IS NOT NULL");
    assert.equal(rows.length, 0);
    assert.equal(await isSignedIn(), false);
  });

  test('an idle session expires', async () => {
    await signIn();
    await db.query("UPDATE session SET expire = now() - interval '1 day'");
    assert.equal(await isSignedIn(), false);
  });

  test('a session ends after 8 hours even when in use', async () => {
    await signIn();
    const nineHoursAgo = Date.now() - 9 * 60 * 60 * 1000;
    await db.query(
      "UPDATE session SET sess = jsonb_set(sess::jsonb, '{signedInAt}', to_jsonb($1::bigint))::json", [nineHoursAgo]);
    assert.equal(await isSignedIn(), false);
  });

  test('deactivating an employee ends their access immediately', async () => {
    await signIn();
    assert.equal(await isSignedIn(), true);
    await saveEmployee({ isActive: false });
    assert.equal(await isSignedIn(), false);
  });

  test('the sixth attempt is blocked after five failures', async () => {
    for (let i = 0; i < 5; i += 1) {
      assert.equal((await signIn({ password: 'incorrect password' })).status, 401);
    }
    const blocked = await signIn();
    assert.equal(blocked.status, 429);
    assert.match(blocked.text, /Too many attempts/);
  });
});
