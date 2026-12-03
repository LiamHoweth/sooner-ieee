// Shared by the command-line scripts. Must match src/auth.ts (HASH_PREFIX and SCRYPT_PARAMS);
// test/api.test.ts checks that a hash made here verifies in the API.
import { randomBytes, scrypt } from 'node:crypto';

export const HASH_PREFIX = 'scrypt-v2';
export const SCRYPT_PARAMS = { N: 131072, r: 8, p: 1, maxmem: 256 * 1024 * 1024 };

export async function hashPassword(password) {
  const salt = randomBytes(32);
  const key = await new Promise((resolve, reject) =>
    scrypt(password, salt, 64, SCRYPT_PARAMS, (error, derived) => (error ? reject(error) : resolve(derived))),
  );
  return `${HASH_PREFIX}$${salt.toString('base64url')}$${key.toString('base64url')}`;
}
