import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

import { audit, type Db, now } from './db.js';

// Password hashes are `<version>$<salt>$<key>` (base64url). scrypt-v2 is current; scrypt-v1 hashes
// still verify and are upgraded to v2 at the next successful sign-in. Keep these parameters in step
// with server/scripts/password-hash.mjs (a test checks they match).
const HASH_PREFIX = 'scrypt-v2';
const SCRYPT_PARAMS = {
  // OWASP's scrypt recommendation (N=2^17, r=8, p=1): about 128 MiB per hash.
  'scrypt-v2': { N: 131072, r: 8, p: 1, maxmem: 256 * 1024 * 1024 },
  'scrypt-v1': { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 },
} as const;
type HashVersion = keyof typeof SCRYPT_PARAMS;

export const SESSION_HOURS = 12;
export const REMEMBER_DAYS = 30;
export const MIN_PASSWORD_LENGTH = 12;

export type Role = 'owner' | 'admin';

export type Admin = {
  id: number;
  username: string;
  email: string;
  display_name: string;
  role: Role;
  created_at: string;
  last_login_at: string | null;
  disabled_at: string | null;
};

const ADMIN_COLUMNS = 'id, username, email, display_name, role, created_at, last_login_at, disabled_at';

function deriveKey(password: string, salt: Buffer, version: HashVersion = HASH_PREFIX) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, 64, SCRYPT_PARAMS[version], (error, key) => (error ? reject(error) : resolve(key)));
  });
}

function decodeHash(value: string) {
  const parts = value.split('$');
  if (parts.length !== 3 || !(parts[0] in SCRYPT_PARAMS)) return null;
  const salt = Buffer.from(parts[1], 'base64url');
  const key = Buffer.from(parts[2], 'base64url');
  if (salt.length !== 32 || key.length !== 64) return null;
  return { version: parts[0] as HashVersion, salt, key };
}

/** True for a valid hash made with older parameters, which should be replaced at the next sign-in. */
export function needsRehash(passwordHash: string) {
  const parsed = decodeHash(passwordHash);
  return parsed !== null && parsed.version !== HASH_PREFIX;
}

export function passwordProblem(password: string) {
  if (password.length < MIN_PASSWORD_LENGTH) return `Use at least ${MIN_PASSWORD_LENGTH} characters.`;
  if (Buffer.byteLength(password) > 1024) return 'That password is too long.';
  return null;
}

export async function hashPassword(password: string) {
  const problem = passwordProblem(password);
  if (problem) throw new Error(problem);
  const salt = randomBytes(32);
  const key = await deriveKey(password, salt);
  return `${HASH_PREFIX}$${salt.toString('base64url')}$${key.toString('base64url')}`;
}

export function isPasswordHash(value: string) {
  return decodeHash(value) !== null;
}

export async function verifyPassword(password: string, passwordHash: string) {
  const parsed = decodeHash(passwordHash);
  if (!parsed || Buffer.byteLength(password) > 1024) return false;
  const actual = await deriveKey(password, parsed.salt, parsed.version);
  return timingSafeEqual(actual, parsed.key);
}

// A real hash to compare against when the username is unknown, so response time
// does not reveal which usernames exist.
let decoyHash: Promise<string> | null = null;
function decoy() {
  decoyHash ??= hashPassword(randomBytes(24).toString('base64url'));
  return decoyHash;
}

export function sha256(value: string) {
  return createHash('sha256').update(value).digest('hex');
}

export function newToken() {
  return randomBytes(32).toString('base64url');
}

function throttleRow(db: Db, key: string, windowSeconds: number) {
  const row = db.prepare('SELECT count, window_start FROM throttles WHERE key = ?').get(key) as
    | { count: number; window_start: number }
    | undefined;
  const nowSeconds = Math.floor(Date.now() / 1000);
  return row && nowSeconds - row.window_start < windowSeconds ? row : null;
}

/** Counts one event against `key` in a fixed window persisted in SQLite. */
export function hit(db: Db, key: string, windowSeconds: number) {
  const nowSeconds = Math.floor(Date.now() / 1000);
  if (throttleRow(db, key, windowSeconds)) {
    db.prepare('UPDATE throttles SET count = count + 1 WHERE key = ?').run(key);
  } else {
    db.prepare(
      'INSERT INTO throttles (key, count, window_start) VALUES (?, 1, ?) ON CONFLICT(key) DO UPDATE SET count = 1, window_start = excluded.window_start',
    ).run(key, nowSeconds);
  }
}

/** True once `limit` events have been counted against `key` in the current window. Counts nothing. */
export function limited(db: Db, key: string, limit: number, windowSeconds: number) {
  return (throttleRow(db, key, windowSeconds)?.count ?? 0) >= limit;
}

export function clearThrottle(db: Db, key: string) {
  db.prepare('DELETE FROM throttles WHERE key = ?').run(key);
}

/** Fixed-window counter persisted in SQLite. Counts this call; returns false once `limit` is exceeded. */
export function allow(db: Db, key: string, limit: number, windowSeconds: number) {
  if (limited(db, key, limit, windowSeconds)) return false;
  hit(db, key, windowSeconds);
  return true;
}

export function findAdminByLogin(db: Db, login: string) {
  const value = login.trim().toLowerCase();
  return db
    .prepare(`SELECT ${ADMIN_COLUMNS}, password_hash FROM admins WHERE username = ? OR email = ?`)
    .get(value, value) as (Admin & { password_hash: string }) | undefined;
}

export function getAdmin(db: Db, id: number) {
  return db.prepare(`SELECT ${ADMIN_COLUMNS} FROM admins WHERE id = ?`).get(id) as Admin | undefined;
}

export function listAdmins(db: Db) {
  return db.prepare(`SELECT ${ADMIN_COLUMNS} FROM admins ORDER BY role DESC, username`).all() as Admin[];
}

/** Checks a username/email and password. Returns the admin on success, null otherwise (in constant-ish time). */
export async function checkLogin(db: Db, loginName: string, password: string) {
  const admin = findAdminByLogin(db, loginName);
  if (!admin || admin.disabled_at) {
    await verifyPassword(password, await decoy());
    return null;
  }
  if (!(await verifyPassword(password, admin.password_hash))) return null;
  if (needsRehash(admin.password_hash)) {
    db.prepare('UPDATE admins SET password_hash = ? WHERE id = ?').run(await hashPassword(password), admin.id);
  }
  const { password_hash: _hash, ...rest } = admin;
  return rest as Admin;
}

export async function login(db: Db, loginName: string, password: string, remember: boolean, userAgent: string) {
  const admin = await checkLogin(db, loginName, password);
  if (!admin) return null;
  audit(db, admin.id, 'login');
  return startSession(db, admin.id, remember, userAgent);
}

/** Creates a session and returns the shape the sign-in form expects: { token, expiresAt, admin }. */
export function startSession(db: Db, adminId: number, remember: boolean, userAgent: string) {
  const token = newToken();
  const expires = new Date(Date.now() + (remember ? REMEMBER_DAYS * 24 : SESSION_HOURS) * 3600 * 1000);
  db.prepare('INSERT INTO sessions (token_hash, admin_id, created_at, expires_at, user_agent) VALUES (?, ?, ?, ?, ?)').run(
    sha256(token),
    adminId,
    now(),
    expires.toISOString(),
    userAgent.slice(0, 200),
  );
  db.prepare('UPDATE admins SET last_login_at = ? WHERE id = ?').run(now(), adminId);
  return { token, expiresAt: expires.toISOString(), admin: getAdmin(db, adminId)! };
}

export function adminForToken(db: Db, token: string) {
  const row = db
    .prepare(
      `SELECT a.id, a.username, a.email, a.display_name, a.role, a.created_at, a.last_login_at, a.disabled_at, s.expires_at
       FROM sessions s JOIN admins a ON a.id = s.admin_id WHERE s.token_hash = ?`,
    )
    .get(sha256(token)) as (Admin & { expires_at: string }) | undefined;
  if (!row || row.disabled_at || Date.parse(row.expires_at) < Date.now()) return null;
  const { expires_at: _expires, ...admin } = row;
  return admin as Admin;
}

export function logout(db: Db, token: string) {
  db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha256(token));
}

export function endAllSessions(db: Db, adminId: number) {
  db.prepare('DELETE FROM sessions WHERE admin_id = ?').run(adminId);
}

/** Cancels every outstanding password-reset link for an admin. */
export function cancelResets(db: Db, adminId: number) {
  db.prepare('DELETE FROM password_resets WHERE admin_id = ?').run(adminId);
}

export function pruneExpired(db: Db) {
  const stamp = now();
  db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(stamp);
  db.prepare('DELETE FROM password_resets WHERE expires_at < ? OR used_at IS NOT NULL').run(stamp);
  // Keep finished invites for a month so the activity log still makes sense, then drop them.
  db.prepare('DELETE FROM admin_invites WHERE expires_at < ?').run(new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString());
  db.prepare('DELETE FROM throttles WHERE window_start < ?').run(Math.floor(Date.now() / 1000) - 86400);
}

/** Creates the first owner from environment variables when no admins exist yet. */
export function bootstrapOwner(db: Db, owner: { username: string; email: string; passwordHash: string } | null) {
  const count = (db.prepare('SELECT COUNT(*) AS n FROM admins').get() as { n: number }).n;
  if (count > 0 || !owner) return false;
  if (!isPasswordHash(owner.passwordHash)) {
    throw new Error('BOOTSTRAP_OWNER_PASSWORD_HASH is not a valid scrypt hash. Run `npm run hash-password`.');
  }
  const stamp = now();
  db.prepare(
    `INSERT INTO admins (username, email, display_name, role, password_hash, created_at, updated_at)
     VALUES (?, ?, ?, 'owner', ?, ?, ?)`,
  ).run(owner.username, owner.email, owner.username, owner.passwordHash, stamp, stamp);
  audit(db, null, 'bootstrap-owner', owner.username);
  return true;
}
