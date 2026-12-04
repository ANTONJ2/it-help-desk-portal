import assert from 'node:assert/strict';
import { test } from 'node:test';
import { incidentListQuery, isSafeValue, isSysId } from '../../src/servicenow/queryBuilder.js';

const CALLER = 'a'.repeat(32);

test('a list query always starts with the employee', () => {
  assert.equal(
    incidentListQuery(CALLER, { search: 'printer', state: '2', sort: 'title', direction: 'asc' }),
    `caller_id=${CALLER}^state=2^numberLIKEprinter^ORshort_descriptionLIKEprinter`
      + '^ORDERBYshort_description^ORDERBYDESCnumber',
  );
});

test('search text cannot add conditions or run scripts', () => {
  for (const search of ['x^NQactive=true', 'x^ORcaller_id!=1', 'javascript:gs.getUserID()', 'JavaScript:x', 'a\nb']) {
    assert.equal(isSafeValue(search), false);
    assert.throws(() => incidentListQuery(CALLER, { search }), TypeError);
  }
});

test('unknown sort options fall back to the created date', () => {
  assert.match(incidentListQuery(CALLER, { sort: 'sys_id^x' }), /ORDERBYDESCsys_created_on/);
});

test('a query without a valid employee is refused', () => {
  for (const caller of [undefined, '', 'abc', `${CALLER}^NQ`]) {
    assert.throws(() => incidentListQuery(caller), TypeError);
    assert.equal(isSysId(caller), false);
  }
});
