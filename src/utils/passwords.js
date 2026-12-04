import { randomUUID } from 'node:crypto';
import bcrypt from 'bcrypt';

const COST = 12;
const MIN_LENGTH = 12;
const MAX_BYTES = 72; // bcrypt ignores anything after 72 bytes.

// Compared when no account exists, so both cases take a similar time.
const UNUSED_HASH = bcrypt.hashSync(randomUUID(), COST);

export async function hashPassword(password) {
  if (password.length < MIN_LENGTH || Buffer.byteLength(password) > MAX_BYTES) {
    throw new Error(`The password must be ${MIN_LENGTH} to ${MAX_BYTES} characters long.`);
  }
  return bcrypt.hash(password, COST);
}

/** Pass no hash when the account does not exist. The result is then false. */
export async function verifyPassword(password, hash) {
  const matches = await bcrypt.compare(password, hash ?? UNUSED_HASH);
  return Boolean(hash) && matches && Buffer.byteLength(password) <= MAX_BYTES;
}
