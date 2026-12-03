// Encryption for database backups. A backup is encrypted with a fresh AES-256-GCM key, and that
// key is wrapped with an RSA public key. Only the matching private key (kept offline by an
// owner, never on Railway) can open it, so a backup copied anywhere is useless without it.
//
// File layout: "IEEEBK1\n" | 2-byte wrapped-key length | wrapped key | 12-byte IV | 16-byte tag | ciphertext
import { constants, createCipheriv, createDecipheriv, generateKeyPairSync, privateDecrypt, publicEncrypt, randomBytes } from 'node:crypto';

const MAGIC = Buffer.from('IEEEBK1\n');
const OAEP = { padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' };

export function generateBackupKeys() {
  return generateKeyPairSync('rsa', {
    modulusLength: 4096,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
}

export function encryptBackup(plain, publicKeyPem) {
  const key = randomBytes(32);
  const iv = randomBytes(12);
  const wrapped = publicEncrypt({ key: publicKeyPem, ...OAEP }, key);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const body = Buffer.concat([cipher.update(plain), cipher.final()]);
  const length = Buffer.alloc(2);
  length.writeUInt16BE(wrapped.length);
  return Buffer.concat([MAGIC, length, wrapped, iv, cipher.getAuthTag(), body]);
}

export function decryptBackup(sealed, privateKeyPem) {
  if (!sealed.subarray(0, MAGIC.length).equals(MAGIC)) throw new Error('Not an encrypted IEEE Sooners backup.');
  let offset = MAGIC.length;
  const length = sealed.readUInt16BE(offset);
  offset += 2;
  const key = privateDecrypt({ key: privateKeyPem, ...OAEP }, sealed.subarray(offset, offset + length));
  offset += length;
  const iv = sealed.subarray(offset, offset + 12);
  const tag = sealed.subarray(offset + 12, offset + 28);
  const decipher = createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(sealed.subarray(offset + 28)), decipher.final()]);
}
