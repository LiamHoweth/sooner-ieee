// Makes a key pair for encrypted backups. Run on your own computer, not on Railway.
// Usage: npm run backup-keys -- <folder>   (default: the current folder)
// - backup-public.pem: put its contents in the API's BACKUP_PUBLIC_KEY variable.
// - backup-private.pem: keep it offline (a password manager or an encrypted drive) and hand it
//   to the next webmaster. Without it, encrypted backups can't be restored.
import { existsSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { generateBackupKeys } from './backup-crypto.mjs';

const dir = path.resolve(process.argv[2] ?? '.');
const files = { public: path.join(dir, 'backup-public.pem'), private: path.join(dir, 'backup-private.pem') };
if (existsSync(files.public) || existsSync(files.private)) {
  console.error(`Keys already exist in ${dir}. Move them first; overwriting would make old backups unreadable.`);
  process.exit(1);
}
const { publicKey, privateKey } = generateBackupKeys();
writeFileSync(files.public, publicKey);
writeFileSync(files.private, privateKey, { mode: 0o600 });
console.log(`Wrote ${files.public} and ${files.private}. Keep the private key offline.`);
