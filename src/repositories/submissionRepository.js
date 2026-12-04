/** Remembers which form submissions have already been used. */
export function createSubmissionRepository(db) {
  return {
    /** Returns true only for the first request that uses this key. */
    async claim(key, employeeId) {
      const { rowCount } = await db.query(
        'INSERT INTO submission_keys (key, employee_id) VALUES ($1, $2) ON CONFLICT (key) DO NOTHING',
        [key, employeeId],
      );
      return rowCount === 1;
    },
  };
}
