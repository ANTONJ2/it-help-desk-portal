import pg from 'pg';

/** Finds the first portal account that is linked to a real ServiceNow user. */
export async function findTestCaller(databaseUrl) {
  const db = new pg.Client({ connectionString: databaseUrl });
  await db.connect();
  try {
    const { rows } = await db.query(
      "SELECT servicenow_sys_id FROM employees WHERE is_active AND servicenow_sys_id !~ '^0+$' ORDER BY id LIMIT 1");
    if (!rows[0]) throw new Error('Link a portal account to a ServiceNow user first: npm run employee:save');
    return rows[0].servicenow_sys_id;
  } finally {
    await db.end();
  }
}
