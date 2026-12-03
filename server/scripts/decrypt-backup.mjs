// Opens an encrypted database backup. Usage: npm run decrypt-backup -- <file.enc> <private-key.pem> [output]
import { readFileSync, writeFileSync } from 'node:fs';

import { decryptBackup } from './backup-crypto.mjs';

const [input, keyFile, output = input.replace(/\.enc$/, '')] = process.argv.slice(2);
if (!input || !keyFile || output === input) {
  console.error('Usage: npm run decrypt-backup -- <ieee-sooners.sqlite.enc> <backup-private.pem> [output.sqlite]');
  process.exit(1);
}
writeFileSync(output, decryptBackup(readFileSync(input), readFileSync(keyFile, 'utf8')), { mode: 0o600 });
console.log(`Decrypted to ${output}`);
