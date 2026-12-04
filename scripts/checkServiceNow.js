/**
 * Checks what the integration user can and cannot do in ServiceNow.
 * It creates one clearly labelled test incident.
 */
import { setTimeout as delay } from 'node:timers/promises';
import { loadConfig } from '../src/config/env.js';
import { loadServiceNowSettings } from '../src/config/servicenow.js';
import { findTestCaller } from './lib/findTestCaller.js';

const TITLE = '[Portal check] Safe to delete';
// Urgency 3 is ServiceNow's default, so another value proves that it was saved.
const NEW_TICKET = { short_description: TITLE, description: 'Permission check', category: 'hardware', urgency: '2' };
const COMMENT = 'Comment from the portal permission check';
const INCIDENT = '/api/now/table/incident';

const LOGIN_HELP = {
  401: 'Check the username and password in .env. In ServiceNow, the user must be active, not locked out, '
    + 'and have "Web service access only" ticked and "Password needs reset" unticked.',
  403: 'The password works but access is denied. Run 02-setup-portal-access.js again.',
};

let failures = 0;
function report(name, passed, detail = '') {
  if (!passed) failures += 1;
  console.log(`${passed ? 'PASS' : 'FAIL'}  ${name}${passed || !detail ? '' : `\n      ${detail}`}`);
  return passed;
}

function createCaller({ baseUrl, username, password }) {
  const authorization = `Basic ${Buffer.from(`${username}:${password}`).toString('base64')}`;
  return async (method, path, { query = {}, body } = {}) => {
    const response = await fetch(`${baseUrl}${path}?${new URLSearchParams(query)}`, {
      method,
      headers: { authorization, accept: 'application/json', 'content-type': 'application/json' },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(20_000),
      redirect: 'error', // Never send the password to another address.
    });
    const text = await response.text();
    const isJson = response.headers.get('content-type')?.includes('json');
    return { status: response.status, isJson, result: isJson && text ? JSON.parse(text).result : undefined };
  };
}

async function runChecks(call, callerId) {
  const signIn = () => call('GET', INCIDENT, { query: { sysparm_limit: 1, sysparm_fields: 'sys_id' } });
  let login = await signIn();
  if (login.status >= 500) {
    // The first request can fail briefly, for example after access rules change.
    console.log(`INFO  ServiceNow returned ${login.status}. Trying once more.`);
    await delay(3000);
    login = await signIn();
  }
  if (!report('The integration user can sign in and read incidents', login.status === 200 && login.isJson,
    LOGIN_HELP[login.status] ?? `Status ${login.status}. The instance may be asleep: open it in a browser, then retry.`)) return;

  const created = await call('POST', INCIDENT, {
    query: { sysparm_fields: 'sys_id,number' },
    body: { ...NEW_TICKET, caller_id: callerId },
  });
  if (!report('It can create an incident', created.status === 201, `Status ${created.status}`)) return;
  console.log(`      Test incident: ${created.result.number}`);

  const path = `${INCIDENT}/${created.result.sys_id}`;
  const read = async (fields, query = {}) => (
    await call('GET', path, { query: { sysparm_fields: fields, sysparm_exclude_reference_link: true, ...query } })
  ).result ?? {};

  const before = await read('caller_id,opened_by,state,short_description,description,category,urgency');
  const notSaved = Object.keys(NEW_TICKET).filter((field) => before[field] !== NEW_TICKET[field]);
  report('Every field of a new ticket is saved', notSaved.length === 0, `Not saved: ${notSaved.join(', ')}`);
  report('The incident belongs to the employee', before.caller_id === callerId, `caller_id was "${before.caller_id}"`);
  report('The employee is recorded as the opener', before.opened_by === callerId, `opened_by was "${before.opened_by}"`);

  const found = await call('GET', INCIDENT, { query: {
    sysparm_query: `caller_id=${callerId}^short_descriptionLIKEPortal check^ORDERBYDESCsys_created_on`,
    sysparm_fields: 'sys_id', sysparm_limit: 5,
  } });
  report('It can search and sort an employee\'s incidents',
    Boolean(found.result?.some((row) => row.sys_id === created.result.sys_id)), `Status ${found.status}`);

  const comment = await call('PATCH', path, { query: { sysparm_fields: 'sys_id' }, body: { comments: COMMENT } });
  const history = await read('comments', { sysparm_display_value: true });
  report('It can add a comment', comment.status === 200 && Boolean(history.comments?.includes(COMMENT)),
    `Status ${comment.status}; comment visible afterwards: ${Boolean(history.comments)}`);

  const notes = await read('number,work_notes,comments_and_work_notes');
  report('It cannot read work notes',
    Boolean(notes.number) && !('work_notes' in notes) && !('comments_and_work_notes' in notes),
    `Fields returned: ${Object.keys(notes).join(', ')}`);

  await call('PATCH', path, {
    query: { sysparm_fields: 'sys_id' },
    body: { short_description: 'Changed', description: 'Changed', urgency: '1', state: '2' },
  });
  const after = await read('short_description,description,urgency,state');
  const changed = Object.keys(after).filter((field) => after[field] !== before[field]);
  report('It cannot change other incident fields', Object.keys(after).length > 0 && changed.length === 0,
    `Changed: ${changed.join(', ')}`);

  const journal = await call('GET', '/api/now/table/sys_journal_field', { query: { sysparm_limit: 1 } });
  report('It cannot read the journal table directly', !journal.result?.length, 'Journal entries were returned');

  const deleted = await call('DELETE', path);
  report('It cannot delete incidents', deleted.status === 403 || deleted.status === 404, `Status ${deleted.status}`);

  // Information for the next phase, not a requirement.
  const user = await call('GET', `/api/now/table/sys_user/${callerId}`, { query: { sysparm_fields: 'sys_id,email,active' } });
  console.log(`INFO  Employee record fields it can read: ${Object.keys(user.result ?? {}).join(', ') || 'none'}`);
}

try {
  const call = createCaller(loadServiceNowSettings());
  await runChecks(call, await findTestCaller(loadConfig().databaseUrl));
  console.log(failures ? `\n${failures} check(s) failed.` : '\nAll checks passed.');
  process.exitCode = failures ? 1 : 0;
} catch (err) {
  console.error(`Check stopped: ${err.message}${err.cause ? ` (${err.cause.code ?? err.cause.message})` : ''}`);
  process.exitCode = 1;
}
