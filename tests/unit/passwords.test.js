import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hashPassword, verifyPassword } from '../../src/utils/passwords.js';

test('accepts only the original password', async () => {
  const hash = await hashPassword('correct horse battery');
  assert.equal(await verifyPassword('correct horse battery', hash), true);
  assert.equal(await verifyPassword('wrong horse battery', hash), false);
});

test('rejects every password when there is no account', async () => {
  assert.equal(await verifyPassword('anything at all', undefined), false);
});

test('rejects passwords that are too short or too long for bcrypt', async () => {
  await assert.rejects(hashPassword('short'));
  await assert.rejects(hashPassword('x'.repeat(73)));
});

test('does not accept extra characters after a 72-byte password', async () => {
  const hash = await hashPassword('x'.repeat(72));
  assert.equal(await verifyPassword('x'.repeat(73), hash), false);
});
