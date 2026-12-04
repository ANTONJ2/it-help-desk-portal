/** Creates an employee account, or updates the one with the same email. */
import pg from 'pg';
import { loadConfig } from '../src/config/env.js';
import { loadServiceNowSettings } from '../src/config/servicenow.js';
import { createEmployeeRepository } from '../src/repositories/employeeRepository.js';
import { createServiceNowClient } from '../src/servicenow/client.js';
import { createUserApi } from '../src/servicenow/userApi.js';
import { createLogger } from '../src/utils/logger.js';
import { hashPassword } from '../src/utils/passwords.js';
import { createPrompt } from './lib/prompt.js';

// PostgreSQL error codes, in plain language.
function explain(err) {
  if (err.code === '23505') return 'That ServiceNow user is already linked to another employee.';
  if (err.code === '23514') return 'Check the name, the email and the sys_id (32 characters, 0-9 and a-f).';
  return err.message || err.code;
}

async function checkServiceNowUser(sysId) {
  const client = createServiceNowClient({ ...loadServiceNowSettings(), logger: createLogger('silent') });
  const user = await createUserApi(client).findById(sysId);
  if (!user?.isActive) throw new Error('No active ServiceNow user has that sys_id.');
  console.log(`Found ServiceNow user: ${user.email || 'no email'}`);
}

async function askForEmployee() {
  const prompt = createPrompt();
  try {
    const name = await prompt.ask('Full name: ');
    const email = await prompt.ask('Email: ');
    const servicenowSysId = (await prompt.ask('ServiceNow user sys_id: ')).toLowerCase();
    await checkServiceNowUser(servicenowSysId);
    const isActive = !/^n/i.test(await prompt.ask('Allow sign-in? (Y/n): '));
    const password = await prompt.askHidden('Password, at least 12 characters (typing is hidden): ');
    const repeated = await prompt.askHidden('Repeat the password: ');
    if (password !== repeated) throw new Error('The passwords do not match.');
    return { name, email, servicenowSysId, isActive, passwordHash: await hashPassword(password) };
  } finally {
    prompt.close();
  }
}

const db = new pg.Pool({ connectionString: loadConfig().databaseUrl });
try {
  const employee = await createEmployeeRepository(db).save(await askForEmployee());
  console.log(`Saved ${employee.name} (${employee.email}).`);
} catch (err) {
  console.error(`Not saved: ${explain(err)}`);
  process.exitCode = 1;
} finally {
  await db.end();
}
