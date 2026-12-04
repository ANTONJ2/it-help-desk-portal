import { loadConfig } from '../src/config/env.js';
import { migrate } from '../src/db/migrate.js';

const direction = process.argv[2];
if (!['up', 'down'].includes(direction)) {
  console.error('Usage: node --env-file=.env scripts/migrate.js <up|down>');
  process.exit(1);
}

try {
  const applied = await migrate({ databaseUrl: loadConfig().databaseUrl, direction });
  console.log(`Done. Migrations run: ${applied.length}`);
} catch (err) {
  console.error(`Migration failed: ${err.message}`);
  process.exitCode = 1;
}
