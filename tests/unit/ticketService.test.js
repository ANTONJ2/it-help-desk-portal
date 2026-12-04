import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ServiceNowError } from '../../src/servicenow/errors.js';
import { createTicketService } from '../../src/services/ticketService.js';
import { createLogger } from '../../src/utils/logger.js';

const employee = { id: 1, servicenowSysId: 'a'.repeat(32) };

function build({ create, find, isFirst = true }) {
  const calls = { create: 0, find: 0 };
  const tickets = createTicketService({
    incidents: {
      create: async () => { calls.create += 1; return create(); },
      findBySubmissionKey: async () => { calls.find += 1; return find(calls.find); },
    },
    submissions: { claim: async () => isFirst },
    logger: createLogger('silent'),
    wait: async () => {},
  });
  return { calls, raise: () => tickets.raise(employee, {}, 'key') };
}
const failWith = (code) => () => { throw new ServiceNowError(code, 'failed', 'POST'); };

test('a repeated submission waits for the first one and never creates another ticket', async () => {
  const { calls, raise } = build({ isFirst: false, find: (attempt) => (attempt === 3 ? { number: 'INC1' } : null) });
  assert.equal((await raise()).number, 'INC1');
  assert.deepEqual(calls, { create: 0, find: 3 });
});

test('returns null when a timed-out ticket cannot be found', async () => {
  const { calls, raise } = build({ create: failWith('timeout'), find: () => null });
  assert.equal(await raise(), null);
  assert.deepEqual(calls, { create: 1, find: 5 });
});

test('returns null when ServiceNow also fails during the lookup', async () => {
  const { raise } = build({ create: failWith('unreachable'), find: failWith('unreachable') });
  assert.equal(await raise(), null);
});

test('a definite refusal is reported without a lookup', async () => {
  const { calls, raise } = build({ create: failWith('permission'), find: () => null });
  await assert.rejects(raise(), { code: 'permission' });
  assert.equal(calls.find, 0);
});
