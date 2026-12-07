// Regression tests for the 2026-12-03 security audit fixes.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomBytes, scrypt } from 'node:crypto';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { pathToFileURL } from 'node:url';

import { createApp } from '../src/app.js';
import { bootstrapOwner, hashPassword, needsRehash, sha256, verifyPassword } from '../src/auth.js';
import { loadConfig } from '../src/config.js';
import { type Db, now, openDatabase, purgeOldInbox } from '../src/db.js';
import { ipBucket } from '../src/net.js';

const SITE = 'http://localhost:4317';
const OWNER_PASSWORD = 'correct horse battery';

type Sent = { to: string[]; subject: string; text: string };

let dir: string;
let db: Db;
let app: ReturnType<typeof createApp>;
let sent: Sent[] = [];
let ownerToken = '';

async function call(method: string, url: string, body?: unknown, token?: string, headers: Record<string, string> = {}) {
  const init: RequestInit = { method, headers: { ...headers } };
  if (token) (init.headers as Record<string, string>).Authorization = `Bearer ${token}`;
  if (body instanceof FormData) init.body = body;
  else if (body !== undefined) {
    (init.headers as Record<string, string>)['Content-Type'] = 'application/json';
    init.body = JSON.stringify(body);
  }
  const res = await app.request(url, init);
  const type = res.headers.get('content-type') ?? '';
  return { status: res.status, data: (type.includes('json') ? await res.json() : await res.text()) as any };
}

const from = (address: string) => ({ 'X-Real-IP': address });

async function signIn(login: string, password: string, address = '192.0.2.1') {
  const res = await call('POST', '/api/auth/login', { login, password }, undefined, from(address));
  assert.equal(res.status, 200, JSON.stringify(res.data));
  return res.data.token as string;
}

/** A v1 hash, made the way the API made them before the audit. */
async function legacyHash(password: string) {
  const salt = randomBytes(32);
  const key = await new Promise<Buffer>((resolve, reject) =>
    scrypt(password, salt, 64, { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }, (error, derived) => (error ? reject(error) : resolve(derived))),
  );
  return `scrypt-v1$${salt.toString('base64url')}$${key.toString('base64url')}`;
}

function addReset(adminId: number, token: string) {
  db.prepare('INSERT INTO password_resets (token_hash, admin_id, expires_at) VALUES (?, ?, ?)').run(
    sha256(token),
    adminId,
    new Date(Date.now() + 3600 * 1000).toISOString(),
  );
}

before(async () => {
  dir = mkdtempSync(path.join(tmpdir(), 'ieee-security-'));
  const config = loadConfig({ DATA_DIR: dir, ALLOWED_ORIGINS: SITE, PUBLIC_API_URL: 'https://api.test', TRUST_PROXY: 'true' } as NodeJS.ProcessEnv);
  db = openDatabase(dir);
  bootstrapOwner(db, { username: 'webmaster', email: 'webmaster@gmail.com', passwordHash: await hashPassword(OWNER_PASSWORD) });
  app = createApp({
    db,
    config,
    mailer: { enabled: true, send: async (to, subject, text) => (sent.push({ to, subject, text }), true) },
  });
  ownerToken = await signIn('webmaster', OWNER_PASSWORD);
});

after(() => {
  db.close();
  rmSync(dir, { recursive: true, force: true });
});

describe('password hashing', () => {
  it('makes v2 hashes, still accepts v1 hashes and upgrades them at sign-in', async () => {
    assert.match(await hashPassword('a long passphrase'), /^scrypt-v2\$/);
    const legacy = await legacyHash('an old passphrase 1');
    assert.equal(await verifyPassword('an old passphrase 1', legacy), true);
    assert.equal(needsRehash(legacy), true);
    db.prepare(
      "INSERT INTO admins (username, email, display_name, role, password_hash, created_at, updated_at) VALUES ('legacy', 'legacy@gmail.com', 'Legacy', 'admin', ?, ?, ?)",
    ).run(legacy, now(), now());
    await signIn('legacy', 'an old passphrase 1');
    const stored = (db.prepare("SELECT password_hash FROM admins WHERE username = 'legacy'").get() as { password_hash: string }).password_hash;
    assert.match(stored, /^scrypt-v2\$/);
    await signIn('legacy', 'an old passphrase 1');
  });

  it('accepts hashes made by the command-line scripts', async () => {
    const script = (await import(pathToFileURL(path.resolve('scripts/password-hash.mjs')).href)) as { hashPassword: (p: string) => Promise<string> };
    const hash = await script.hashPassword('made by the script');
    assert.equal(needsRehash(hash), false);
    assert.equal(await verifyPassword('made by the script', hash), true);
  });
});

describe('sign-in throttling', () => {
  it('locks out one address after 10 failures without locking the officer out everywhere', async () => {
    await call('POST', '/api/admin/users', { username: 'officer', email: 'officer@gmail.com', displayName: 'Officer', password: 'officer passphrase' }, ownerToken);
    let last = 0;
    for (let i = 0; i < 11; i++) {
      last = (await call('POST', '/api/auth/login', { login: 'officer', password: 'wrong guess here' }, undefined, from('203.0.113.66'))).status;
    }
    assert.equal(last, 429);
    // Using the email instead of the username doesn't get a fresh allowance.
    assert.equal((await call('POST', '/api/auth/login', { login: 'officer@gmail.com', password: 'wrong guess here' }, undefined, from('203.0.113.66'))).status, 429);
    // The real officer, somewhere else, can still sign in.
    await signIn('officer', 'officer passphrase', '198.51.100.7');
  });

  it("doesn't count successful sign-ins", async () => {
    for (let i = 0; i < 12; i++) await signIn('officer', 'officer passphrase', '198.51.100.8');
  });

  it('treats a whole IPv6 /64 as one address', () => {
    assert.equal(ipBucket('2001:db8:1:2:aaaa::1'), '2001:db8:1:2::/64');
    assert.equal(ipBucket('2001:db8:1:2:ffff:ffff:ffff:ffff'), '2001:db8:1:2::/64');
    assert.equal(ipBucket('2001:db8::1'), '2001:db8:0:0::/64');
    assert.equal(ipBucket('::ffff:203.0.113.5'), '203.0.113.5');
    assert.equal(ipBucket('203.0.113.5'), '203.0.113.5');
  });
});

describe('account email', () => {
  it('needs the current password to change, tells the old address and cancels reset links', async () => {
    const token = await signIn('officer', 'officer passphrase', '198.51.100.9');
    const officer = db.prepare("SELECT id FROM admins WHERE username = 'officer'").get() as { id: number };
    addReset(officer.id, 'r'.repeat(43));

    const without = await call('PATCH', '/api/auth/me', { displayName: 'Officer', email: 'attacker@evil.example' }, token);
    assert.equal(without.status, 400);
    assert.equal(without.data.field, 'password');
    const wrong = await call('PATCH', '/api/auth/me', { displayName: 'Officer', email: 'attacker@evil.example', password: 'not my password' }, token);
    assert.equal(wrong.status, 400);

    // Renaming alone doesn't need the password.
    assert.equal((await call('PATCH', '/api/auth/me', { displayName: 'Officer Two', email: 'officer@gmail.com' }, token)).status, 200);

    sent = [];
    const ok = await call('PATCH', '/api/auth/me', { displayName: 'Officer Two', email: 'new.officer@gmail.com', password: 'officer passphrase' }, token);
    assert.equal(ok.status, 200, JSON.stringify(ok.data));
    assert.equal(ok.data.admin.email, 'new.officer@gmail.com');
    assert.deepEqual(sent.map((mail) => mail.to), [['officer@gmail.com']]);
    assert.equal((db.prepare('SELECT COUNT(*) AS n FROM password_resets WHERE admin_id = ?').get(officer.id) as { n: number }).n, 0);
  });
});

describe('password resets', () => {
  it('lets a link work once, even when two requests arrive together', async () => {
    const officer = db.prepare("SELECT id FROM admins WHERE username = 'officer'").get() as { id: number };
    const token = 'a'.repeat(43);
    addReset(officer.id, token);
    const [one, two] = await Promise.all([
      call('POST', '/api/auth/reset', { token, password: 'first new passphrase' }, undefined, from('192.0.2.50')),
      call('POST', '/api/auth/reset', { token, password: 'second new passphrase' }, undefined, from('192.0.2.50')),
    ]);
    assert.deepEqual([one.status, two.status].sort(), [200, 400]);
  });

  it('cancels older links when a new one is requested', async () => {
    const officer = db.prepare("SELECT id FROM admins WHERE username = 'officer'").get() as { id: number };
    addReset(officer.id, 'b'.repeat(43));
    assert.equal((await call('POST', '/api/auth/forgot', { login: 'officer' }, undefined, from('192.0.2.51'))).status, 200);
    const reset = await call('POST', '/api/auth/reset', { token: 'b'.repeat(43), password: 'stale link passphrase' }, undefined, from('192.0.2.51'));
    assert.equal(reset.status, 400);
    assert.equal((db.prepare('SELECT COUNT(*) AS n FROM password_resets WHERE admin_id = ?').get(officer.id) as { n: number }).n, 1);
  });
});

describe('posts and public routes', () => {
  it('refuses links that look local but go to another site', async () => {
    for (const url of ['//evil.example/login', '/\\evil.example']) {
      const res = await call('POST', '/api/admin/posts', { title: 'Link', blocks: [{ type: 'button', label: 'Go', url }] }, ownerToken);
      assert.equal(res.status, 400, url);
    }
    assert.equal((await call('POST', '/api/admin/posts', { title: 'Local', blocks: [{ type: 'button', label: 'Go', url: '/events' }] }, ownerToken)).status, 201);
  });

  it('answers bad paging values instead of failing', async () => {
    for (const query of ['offset=abc', 'limit=abc', 'offset=1e30', 'limit=1.5&offset=-4']) {
      assert.equal((await call('GET', `/api/posts?${query}`)).status, 200, query);
    }
  });

  it('stores scheduled publish times in one format', async () => {
    const res = await call('POST', '/api/admin/posts', { title: 'Scheduled', status: 'published', publishedAt: '2030-01-01T10:00:00Z' }, ownerToken);
    assert.equal(res.data.post.publishedAt, '2030-01-01T10:00:00.000Z');
  });

  it('rejects oversized JSON on signed-in routes', async () => {
    const res = await call('PATCH', '/api/auth/me', { displayName: 'x', email: 'webmaster@gmail.com', padding: 'x'.repeat(20000) }, ownerToken);
    assert.equal(res.status, 413);
  });
});

describe('owner-only data', () => {
  it('keeps the partnership inquiries CSV to owners', async () => {
    const token = await signIn('officer', 'first new passphrase', '198.51.100.10').catch(() => signIn('officer', 'second new passphrase', '198.51.100.10'));
    assert.equal((await call('GET', '/api/admin/sponsor-applications.csv', undefined, token)).status, 403);
    assert.equal((await call('GET', '/api/admin/sponsor-applications.csv', undefined, ownerToken)).status, 200);
  });
});

describe('invites', () => {
  it('only creates the account with the address the invite was made for', async () => {
    const { token } = (await call('POST', '/api/admin/invites', { email: 'jordan@gmail.com' }, ownerToken)).data;
    const account = { token, username: 'jordan', displayName: 'Jordan', password: 'invited officer 2026' };
    const other = await call('POST', '/api/invites/accept', { ...account, email: 'someone.else@gmail.com' }, undefined, from('192.0.2.60'));
    assert.equal(other.status, 400);
    assert.equal(other.data.field, 'email');
    assert.equal((await call('POST', '/api/invites/accept', { ...account, email: 'jordan@gmail.com' }, undefined, from('192.0.2.60'))).status, 201);
  });

  it("revokes an owner's pending invites when they stop being an owner", async () => {
    const second = await call('POST', '/api/admin/users', { username: 'second', email: 'second@gmail.com', displayName: 'Second', role: 'owner', password: 'second owner pass' }, ownerToken);
    const secondToken = await signIn('second', 'second owner pass', '198.51.100.11');
    const { token } = (await call('POST', '/api/admin/invites', { role: 'owner' }, secondToken)).data;
    assert.equal((await call('PATCH', `/api/admin/users/${second.data.admin.id}`, { role: 'admin' }, ownerToken)).status, 200);
    assert.equal((await call('POST', '/api/invites/lookup', { token }, undefined, from('192.0.2.61'))).status, 410);
  });
});

describe('uploads', () => {
  it('caps how many images one officer can upload in a day', async () => {
    const owner = db.prepare("SELECT id FROM admins WHERE username = 'webmaster'").get() as { id: number };
    const insert = db.prepare('INSERT INTO uploads (id, file_name, mime, size, uploaded_by, created_at) VALUES (?, ?, ?, ?, ?, ?)');
    for (let i = 0; i < 150; i++) insert.run(`fake${String(i).padStart(20, '0')}`, `fake${i}.png`, 'image/png', 10, owner.id, now());
    const form = new FormData();
    form.append('file', new File([Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')], 'a.png'));
    assert.equal((await call('POST', '/api/admin/uploads', form, ownerToken)).status, 429);
  });
});

describe('retention', () => {
  it('deletes only old archived messages and old declined applications', () => {
    const old = new Date(Date.now() - 30 * 31 * 24 * 3600 * 1000).toISOString();
    const recent = now();
    const message = db.prepare("INSERT INTO contact_messages (name, email, topic, message, archived_at, created_at) VALUES ('A', 'a@example.com', 'General', 'hi', ?, ?)");
    message.run(old, old); // old and archived: deleted
    message.run(recent, old); // archived recently: kept
    message.run(null, old); // still open: kept
    const application = db.prepare(
      "INSERT INTO sponsor_applications (organization, contact_name, email, status, created_at, updated_at) VALUES ('Org', 'B', 'b@example.com', ?, ?, ?)",
    );
    application.run('declined', old, old); // deleted
    application.run('accepted', old, old); // kept
    application.run('declined', old, recent); // kept
    assert.deepEqual(purgeOldInbox(db, 24), { messages: 1, applications: 1 });
    assert.deepEqual(purgeOldInbox(db, 0), { messages: 0, applications: 0 });
  });
});

describe('encrypted backups', () => {
  it('writes only an encrypted database that the private key opens', async () => {
    const crypto = (await import(pathToFileURL(path.resolve('scripts/backup-crypto.mjs')).href)) as {
      generateBackupKeys: () => { publicKey: string; privateKey: string };
      decryptBackup: (sealed: Buffer, key: string) => Buffer;
    };
    const { publicKey, privateKey } = crypto.generateBackupKeys();
    const out = mkdtempSync(path.join(tmpdir(), 'ieee-backup-'));
    try {
      execFileSync(process.execPath, ['--disable-warning=ExperimentalWarning', 'scripts/backup.mjs'], {
        env: { ...process.env, DATA_DIR: dir, BACKUP_DIR: out, BACKUP_PUBLIC_KEY: publicKey },
        stdio: 'pipe',
      });
      const [stamp] = readdirSync(out);
      const folder = path.join(out, stamp);
      assert.equal(existsSync(path.join(folder, 'ieee-sooners.sqlite')), false, 'no plaintext copy is left behind');
      const opened = crypto.decryptBackup(readFileSync(path.join(folder, 'ieee-sooners.sqlite.enc')), privateKey);
      assert.equal(opened.subarray(0, 15).toString(), 'SQLite format 3');
      const other = crypto.generateBackupKeys();
      assert.throws(() => crypto.decryptBackup(readFileSync(path.join(folder, 'ieee-sooners.sqlite.enc')), other.privateKey));
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  });
});
