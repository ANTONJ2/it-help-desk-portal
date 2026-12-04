// The password hash is left out so it cannot reach a page by accident.
const COLUMNS = 'id, name, email, servicenow_sys_id AS "servicenowSysId", is_active AS "isActive"';

/** All SQL for employee accounts. Values are always sent as parameters. */
export function createEmployeeRepository(db) {
  return {
    async findById(id) {
      const { rows } = await db.query(`SELECT ${COLUMNS} FROM employees WHERE id = $1`, [id]);
      return rows[0] ?? null;
    },

    /** For sign-in only: this is the one query that returns the password hash. */
    async findForSignIn(email) {
      const { rows } = await db.query(
        `SELECT ${COLUMNS}, password_hash AS "passwordHash" FROM employees WHERE lower(email) = lower($1)`,
        [email],
      );
      return rows[0] ?? null;
    },

    /** Inserts an employee, or updates the one with the same email. */
    async save({ name, email, passwordHash, servicenowSysId, isActive }) {
      const { rows } = await db.query(
        `INSERT INTO employees (name, email, password_hash, servicenow_sys_id, is_active)
         VALUES ($1, lower($2), $3, $4, $5)
         ON CONFLICT (lower(email)) DO UPDATE SET
           name = EXCLUDED.name,
           password_hash = EXCLUDED.password_hash,
           servicenow_sys_id = EXCLUDED.servicenow_sys_id,
           is_active = EXCLUDED.is_active
         RETURNING ${COLUMNS}`,
        [name, email, passwordHash, servicenowSysId, isActive],
      );
      return rows[0];
    },
  };
}
