import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadServiceNowSettings } from '../../src/config/servicenow.js';

const valid = {
  SERVICENOW_URL: 'https://dev1.service-now.com/', SERVICENOW_USERNAME: 'user', SERVICENOW_PASSWORD: 'secret-value',
};

test('accepts an instance URL with a trailing slash', () => {
  assert.equal(loadServiceNowSettings(valid).baseUrl, 'https://dev1.service-now.com');
});

test('refuses to send the password over plain HTTP', () => {
  assert.throws(
    () => loadServiceNowSettings({ ...valid, SERVICENOW_URL: 'http://dev1.service-now.com' }),
    (err) => /https/.test(err.message) && !err.message.includes('secret-value'),
  );
});
