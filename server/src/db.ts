import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export type Db = DatabaseSync;

/**
 * Schema migrations, applied in order and recorded in `schema_migrations`.
 * Never edit a shipped migration; append a new one.
 */
const MIGRATIONS: string[] = [
  `
  CREATE TABLE admins (
    id INTEGER PRIMARY KEY,
    username TEXT NOT NULL UNIQUE,
    email TEXT NOT NULL UNIQUE,
    display_name TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('owner', 'admin')),
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    last_login_at TEXT,
    disabled_at TEXT
  );

  CREATE TABLE sessions (
    token_hash TEXT PRIMARY KEY,
    admin_id INTEGER NOT NULL REFERENCES admins(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    user_agent TEXT
  );
  CREATE INDEX sessions_admin ON sessions(admin_id);

  CREATE TABLE password_resets (
    token_hash TEXT PRIMARY KEY,
    admin_id INTEGER NOT NULL REFERENCES admins(id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL,
    used_at TEXT
  );

  CREATE TABLE throttles (
    key TEXT PRIMARY KEY,
    count INTEGER NOT NULL,
    window_start INTEGER NOT NULL
  );

  CREATE TABLE uploads (
    id TEXT PRIMARY KEY,
    file_name TEXT NOT NULL,
    original_name TEXT,
    mime TEXT NOT NULL,
    size INTEGER NOT NULL,
    width INTEGER,
    height INTEGER,
    uploaded_by INTEGER REFERENCES admins(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE posts (
    id INTEGER PRIMARY KEY,
    slug TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    summary TEXT NOT NULL DEFAULT '',
    category TEXT NOT NULL DEFAULT 'News',
    accent TEXT NOT NULL DEFAULT 'crimson',
    cover_upload_id TEXT REFERENCES uploads(id) ON DELETE SET NULL,
    cover_alt TEXT NOT NULL DEFAULT '',
    blocks TEXT NOT NULL DEFAULT '[]',
    status TEXT NOT NULL CHECK (status IN ('draft', 'published')),
    pinned INTEGER NOT NULL DEFAULT 0,
    author_id INTEGER REFERENCES admins(id) ON DELETE SET NULL,
    published_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX posts_published ON posts(status, published_at);

  CREATE TABLE sponsor_applications (
    id INTEGER PRIMARY KEY,
    organization TEXT NOT NULL,
    contact_name TEXT NOT NULL,
    email TEXT NOT NULL,
    phone TEXT NOT NULL DEFAULT '',
    website TEXT NOT NULL DEFAULT '',
    interests TEXT NOT NULL DEFAULT '[]',
    budget TEXT NOT NULL DEFAULT '',
    timeline TEXT NOT NULL DEFAULT '',
    message TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'contacted', 'accepted', 'declined')),
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE audit_log (
    id INTEGER PRIMARY KEY,
    admin_id INTEGER REFERENCES admins(id) ON DELETE SET NULL,
    action TEXT NOT NULL,
    target TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );
  `,
  // 2: optional "hide after" time for time-sensitive posts.
  `
  ALTER TABLE posts ADD COLUMN expires_at TEXT;
  `,
  // 3: contact form messages, shared by every officer.
  `
  CREATE TABLE contact_messages (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    organization TEXT NOT NULL DEFAULT '',
    topic TEXT NOT NULL,
    message TEXT NOT NULL,
    read_at TEXT,
    read_by INTEGER REFERENCES admins(id) ON DELETE SET NULL,
    archived_at TEXT,
    archived_by INTEGER REFERENCES admins(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL
  );
  CREATE INDEX contact_messages_open ON contact_messages(archived_at, created_at);
  `,
  // 4: single-use invite links for new officer accounts. Only the token's hash is stored.
  `
  CREATE TABLE admin_invites (
    id INTEGER PRIMARY KEY,
    token_hash TEXT NOT NULL UNIQUE,
    email TEXT NOT NULL DEFAULT '',
    display_name TEXT NOT NULL DEFAULT '',
    role TEXT NOT NULL CHECK (role IN ('owner', 'admin')),
    created_by INTEGER REFERENCES admins(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    used_at TEXT,
    used_by INTEGER REFERENCES admins(id) ON DELETE SET NULL,
    revoked_at TEXT
  );
  `,
  // 5: the contact topic "Sponsorship" became "Partnership" (2026-27 partnership packet).
  `
  UPDATE contact_messages SET topic = 'Partnership' WHERE topic = 'Sponsorship';
  `,
];

export function openDatabase(dataDir: string): Db {
  mkdirSync(dataDir, { recursive: true });
  mkdirSync(path.join(dataDir, 'uploads'), { recursive: true });
  const db = new DatabaseSync(path.join(dataDir, 'ieee-sooners.sqlite'));
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  migrate(db);
  return db;
}

export function openMemoryDatabase(): Db {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON;');
  migrate(db);
  return db;
}

/** Applies pending migrations. `through` stops at that version; tests use it to build an older database. */
export function migrate(db: Db, through = MIGRATIONS.length) {
  db.exec('CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL)');
  const row = db.prepare('SELECT MAX(version) AS version FROM schema_migrations').get() as { version: number | null };
  const current = row.version ?? 0;
  for (let index = current; index < Math.min(through, MIGRATIONS.length); index++) {
    db.exec('BEGIN');
    try {
      db.exec(MIGRATIONS[index]);
      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(index + 1, now());
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }
}

export function now() {
  return new Date().toISOString();
}

export function audit(db: Db, adminId: number | null, action: string, target = '') {
  db.prepare('INSERT INTO audit_log (admin_id, action, target, created_at) VALUES (?, ?, ?, ?)').run(
    adminId,
    action,
    target,
    now(),
  );
}

/**
 * Deletes contact messages archived, and partnership inquiries (sponsor_applications) declined, more than `months` ago.
 * Open messages and other applications are kept however old they are. 0 keeps everything.
 */
export function purgeOldInbox(db: Db, months: number) {
  if (months <= 0) return { messages: 0, applications: 0 };
  const cutoff = new Date();
  cutoff.setUTCMonth(cutoff.getUTCMonth() - months);
  const stamp = cutoff.toISOString();
  return {
    messages: Number(db.prepare('DELETE FROM contact_messages WHERE archived_at IS NOT NULL AND archived_at < ?').run(stamp).changes),
    applications: Number(db.prepare("DELETE FROM sponsor_applications WHERE status = 'declined' AND updated_at < ?").run(stamp).changes),
  };
}
