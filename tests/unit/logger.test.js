import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createLogger } from '../../src/utils/logger.js';

function captureLog(entry) {
  let output = '';
  createLogger('info', { write: (line) => { output += line; } }).info(entry, 'test');
  return output;
}

test('logs error basics but not objects attached by libraries', () => {
  const err = Object.assign(new Error('connection lost'), {
    code: 'ECONNRESET',
    client: { secretKey: 'do-not-log' },
  });
  const output = captureLog({ err });
  assert.match(output, /connection lost/);
  assert.match(output, /ECONNRESET/);
  assert.doesNotMatch(output, /do-not-log/);
});

test('redacts passwords and credentials', () => {
  const output = captureLog({
    password: 'do-not-log',
    request: { headers: { authorization: 'do-not-log', cookie: 'do-not-log' } },
  });
  assert.doesNotMatch(output, /do-not-log/);
});
