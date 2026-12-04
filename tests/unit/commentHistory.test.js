/** Tests the script that runs inside ServiceNow, using an in-memory GlideRecord. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import { createGlideRecord } from '../support/fakeGlideRecord.js';

const source = readFileSync(new URL('../../servicenow/source/comment-history.js', import.meta.url), 'utf8');
const ASHA = 'a'.repeat(32);
const BEN = 'b'.repeat(32);
const TICKET = 'c'.repeat(32);

const tables = {
  incident: [{ sys_id: TICKET, caller_id: ASHA }],
  sys_user: [{ user_name: 'agent', name: 'Sam Agent' }, { user_name: 'portal', name: 'Help Desk Portal' }],
  sys_journal_field: [
    { element_id: TICKET, element: 'comments', value: 'First', sys_created_by: 'portal', sys_created_on: '2026-12-05 09:00:00' },
    { element_id: TICKET, element: 'work_notes', value: 'SECRET', sys_created_by: 'agent', sys_created_on: '2026-12-05 09:30:00' },
    { element_id: TICKET, element: 'comments', value: 'Second', sys_created_by: 'agent', sys_created_on: '2026-12-05 10:00:00' },
    { element_id: BEN, element: 'comments', value: 'OTHER TICKET', sys_created_by: 'agent', sys_created_on: '2026-12-05 10:00:00' },
  ],
};

function run({ callerId = ASHA, incidentId = TICKET, hasRole = true } = {}) {
  const answer = { status: 200, body: undefined };
  vm.runInNewContext(source, {
    GlideRecord: createGlideRecord(tables),
    gs: { hasRole: (role) => hasRole && role === 'helpdesk_portal_integration', getUserName: () => 'portal' },
    request: { pathParams: { caller_id: callerId, incident_id: incidentId } },
    response: { setStatus: (status) => { answer.status = status; }, setBody: (body) => { answer.body = body; } },
  });
  return answer;
}

test('returns only public comments for the ticket', () => {
  const { status, body } = run();
  assert.equal(status, 200);
  assert.deepEqual(JSON.parse(JSON.stringify(body.comments)), [
    { text: 'Second', created: '2026-12-05 10:00:00', author: 'Sam Agent', from_portal: false },
    { text: 'First', created: '2026-12-05 09:00:00', author: 'Help Desk Portal', from_portal: true },
  ]);
});

test('refuses users without the portal role', () => {
  assert.deepEqual(run({ hasRole: false }), { status: 403, body: undefined });
});

test('hides tickets that belong to someone else or do not exist', () => {
  for (const request of [{ callerId: BEN }, { incidentId: BEN }, { callerId: '' }, { incidentId: 'x^NQactive=true' }]) {
    assert.deepEqual(run(request), { status: 404, body: undefined });
  }
});
