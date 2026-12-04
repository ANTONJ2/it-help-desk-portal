import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, test } from 'node:test';
import { databaseOptions, openTestDatabase } from '../support/database.js';

describe('database schema', databaseOptions, () => {
  let db;

  before(async () => { db = await openTestDatabase(); });

  beforeEach(() => db.query('TRUNCATE employees CASCADE'));
  after(() => db?.end());

  const addEmployee = ({ email = 'asha@example.com', sysId = 'a'.repeat(32) } = {}) => db.query(
    `INSERT INTO employees (name, email, password_hash, servicenow_sys_id)
     VALUES ($1, $2, $3, $4) RETURNING *`,
    ['Asha Rao', email, 'hash', sysId],
  );

  test('new employees are active', async () => {
    const { rows } = await addEmployee();
    assert.equal(rows[0].is_active, true);
  });

  test('emails are unique regardless of letter case', async () => {
    await addEmployee();
    await assert.rejects(addEmployee({ email: 'ASHA@example.com', sysId: 'b'.repeat(32) }), { code: '23505' });
  });

  test('two employees cannot share a ServiceNow user', async () => {
    await addEmployee();
    await assert.rejects(addEmployee({ email: 'ben@example.com' }), { code: '23505' });
  });

  test('malformed ServiceNow IDs are rejected', async () => {
    await assert.rejects(addEmployee({ sysId: 'not-a-sys-id' }), { code: '23514' });
  });

  test('updates refresh updated_at', async () => {
    const { rows: [created] } = await addEmployee();
    const { rows: [updated] } = await db.query(
      'UPDATE employees SET name = $1 WHERE id = $2 RETURNING updated_at', ['Asha R', created.id]);
    assert.ok(updated.updated_at > created.updated_at);
  });

  test('a submission key can be used only once', async () => {
    const { rows: [employee] } = await addEmployee();
    const useKey = () => db.query(
      'INSERT INTO submission_keys (key, employee_id) VALUES ($1, $2)',
      ['7d4f1c52-3b0e-4a56-9d0e-0f7c5c1f2a11', employee.id]);
    await useKey();
    await assert.rejects(useKey(), { code: '23505' });
  });
});
