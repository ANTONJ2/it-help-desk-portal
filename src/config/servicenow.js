/** Reads and checks the ServiceNow connection settings. */
export function loadServiceNowSettings(env = process.env) {
  const { SERVICENOW_URL, SERVICENOW_USERNAME, SERVICENOW_PASSWORD, SERVICENOW_COMMENTS_PATH = '' } = env;
  const problems = [];

  const url = URL.parse(SERVICENOW_URL ?? '');
  // Plain HTTP would expose the password, so it is only allowed for local tests.
  const isSafe = url?.protocol === 'https:' || url?.hostname === 'localhost';
  if (!isSafe) problems.push('SERVICENOW_URL must start with https://');
  if (!SERVICENOW_USERNAME) problems.push('SERVICENOW_USERNAME is missing');
  if (!SERVICENOW_PASSWORD) problems.push('SERVICENOW_PASSWORD is missing');
  if (SERVICENOW_COMMENTS_PATH && !/^\/api\/[\w/]+$/.test(SERVICENOW_COMMENTS_PATH)) {
    problems.push('SERVICENOW_COMMENTS_PATH must look like /api/12345/helpdesk_portal');
  }

  if (problems.length > 0) {
    throw new Error(`Invalid ServiceNow settings:\n- ${problems.join('\n- ')}`);
  }
  return {
    baseUrl: url.origin,
    username: SERVICENOW_USERNAME,
    password: SERVICENOW_PASSWORD,
    commentsPath: SERVICENOW_COMMENTS_PATH,
  };
}
