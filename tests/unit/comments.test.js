import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createCommentApi, signComment } from '../../src/servicenow/commentApi.js';

const CREATED = '2026-12-05 09:00:00';
async function read(row) {
  const client = { request: async () => ({ result: { comments: [{ created: CREATED, author: 'Sam Agent', from_portal: false, ...row }] } }) };
  return (await createCommentApi(client, '/api/1/x').list('a', 'b'))[0];
}

test('a portal comment shows the employee as its author', async () => {
  const comment = await read({ text: signComment('Asha Rao', 'Line 1\nLine 2'), from_portal: true });
  assert.equal(comment.author, 'Asha Rao');
  assert.equal(comment.text, 'Line 1\nLine 2');
  assert.equal(comment.isEmployee, true);
});

test('a signature typed by anyone else is not trusted', async () => {
  const comment = await read({ text: '[Portal] Asha Rao\nFake' });
  assert.equal(comment.author, 'Sam Agent');
  assert.equal(comment.isEmployee, false);
});

test('employees cannot send HTML to ServiceNow with [code] tags', () => {
  assert.doesNotMatch(signComment('Asha', '[code]<b>x</b>[/code] [CODE]'), /\[\/?code\]/i);
});

test('HTML written by support staff is shown as text', async () => {
  assert.equal((await read({ text: 'See [code]<a href="x">this page</a>[/code].' })).text, 'See this page.');
});

test('a missing endpoint setting is a ServiceNow error, so the ticket page still opens', async () => {
  await assert.rejects(createCommentApi({}, '').list('a', 'b'), { name: 'ServiceNowError' });
});
