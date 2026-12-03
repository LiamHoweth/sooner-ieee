// Snapshot the database and copy uploaded images into <BACKUP_DIR>/<timestamp>/.
// Run where the data lives: locally, or on Railway with `railway ssh` then `npm run backup`.
// Usage: DATA_DIR=/data npm run backup
//
// Encryption (recommended): set BACKUP_PUBLIC_KEY to the public key from `npm run backup-keys`.
// The database snapshot (posts, inbox, sponsor contacts, password hashes) is then written only
// as ieee-sooners.sqlite.enc. Uploaded images are already public on the site, so they're copied
// as they are. Restore with `npm run decrypt-backup -- <file.enc> <private-key.pem>`.
//
// The default BACKUP_DIR is on the same volume as the data, which doesn't survive losing the
// volume. Copy each backup somewhere else afterwards (see docs/BACKEND.md → Backups).
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { encryptBackup } from './backup-crypto.mjs';

const dataDir = process.env.DATA_DIR || path.resolve('storage');
const source = path.join(dataDir, 'ieee-sooners.sqlite');
if (!existsSync(source)) {
  console.error(`No database at ${source}. Set DATA_DIR.`);
  process.exit(1);
}
const publicKey = process.env.BACKUP_PUBLIC_KEY?.replace(/\\n/g, '\n').trim() ?? '';
if (publicKey && !publicKey.includes('BEGIN PUBLIC KEY')) {
  console.error('BACKUP_PUBLIC_KEY is not a PEM public key. Make one with `npm run backup-keys`.');
  process.exit(1);
}

const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const target = path.resolve(process.env.BACKUP_DIR || path.join(dataDir, 'backups'), stamp);
mkdirSync(target, { recursive: true });

const snapshot = path.join(target, 'ieee-sooners.sqlite');
const db = new DatabaseSync(source);
db.prepare('VACUUM INTO ?').run(snapshot);
db.close();
if (publicKey) {
  writeFileSync(`${snapshot}.enc`, encryptBackup(readFileSync(snapshot), publicKey));
  rmSync(snapshot);
}
if (existsSync(path.join(dataDir, 'uploads'))) {
  cpSync(path.join(dataDir, 'uploads'), path.join(target, 'uploads'), { recursive: true });
}
console.log(`Backup written to ${target}${publicKey ? ' (database encrypted)' : ' (NOT encrypted: set BACKUP_PUBLIC_KEY)'}`);
