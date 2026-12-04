/**
 * One-time setup. Creates the portal's database login, its two databases and
 * the .env file. The postgres admin password is used once and never saved.
 */
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { createPrompt } from './lib/prompt.js';

const ROLE = 'helpdesk_app';
const DATABASES = ['helpdesk_portal', 'helpdesk_portal_test'];
const ENV_FILE = fileURLToPath(new URL('../.env', import.meta.url));
const ENV_EXAMPLE = fileURLToPath(new URL('../.env.example', import.meta.url));

async function askAdminPassword() {
  const prompt = createPrompt();
  const password = await prompt.askHidden('Password for the PostgreSQL "postgres" user (typing is hidden): ');
  prompt.close();
  return password;
}

async function createRoleAndDatabases(admin, password) {
  // CREATE statements cannot use $1 parameters. The names are constants above
  // and escapeLiteral quotes the generated password.
  const secret = admin.escapeLiteral(password);
  const role = await admin.query('SELECT 1 FROM pg_roles WHERE rolname = $1', [ROLE]);
  await admin.query(`${role.rowCount ? 'ALTER' : 'CREATE'} ROLE ${ROLE} LOGIN PASSWORD ${secret}`);

  for (const name of DATABASES) {
    const found = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [name]);
    if (!found.rowCount) await admin.query(`CREATE DATABASE ${name} OWNER ${ROLE}`);
  }
}

function writeEnvFile(password, host, port) {
  const url = (name) => `postgres://${ROLE}:${password}@${host}:${port}/${name}`;
  const values = {
    DATABASE_URL: url(DATABASES[0]),
    TEST_DATABASE_URL: url(DATABASES[1]),
    SESSION_SECRET: randomBytes(32).toString('hex'),
  };

  let content = readFileSync(ENV_EXAMPLE, 'utf8');
  for (const [key, value] of Object.entries(values)) {
    content = content.replace(new RegExp(`^${key}=.*$`, 'm'), `${key}=${value}`);
  }
  // "wx" refuses to overwrite an existing file.
  writeFileSync(ENV_FILE, content, { flag: 'wx' });
}

async function main() {
  if (existsSync(ENV_FILE)) {
    throw new Error('.env already exists, so setup has probably been run. Rename .env to run it again.');
  }

  const host = process.env.PGHOST || 'localhost';
  const port = Number(process.env.PGPORT || 5432);
  const adminPassword = process.env.PGPASSWORD
    || await askAdminPassword();

  const admin = new pg.Client({ host, port, user: 'postgres', password: adminPassword, database: 'postgres' });
  const appPassword = randomBytes(24).toString('hex');

  await admin.connect();
  try {
    await createRoleAndDatabases(admin, appPassword);
  } finally {
    await admin.end();
  }
  writeEnvFile(appPassword, host, port);
  console.log('Databases and .env created. Next, run: npm run db:migrate');
}

try {
  await main();
} catch (err) {
  console.error(`Setup failed: ${err.message || err.code}`);
  process.exitCode = 1;
}
