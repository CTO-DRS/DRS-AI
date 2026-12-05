import crypto from 'crypto';

// AES-256-GCM helpers for secrets at rest (e.g. users' GitHub tokens).
// Key: GITHUB_TOKEN_ENC_KEY, 32 bytes, base64 or 64-char hex. Never logged.
const getKey = (): Buffer => {
  const raw = process.env.GITHUB_TOKEN_ENC_KEY || '';
  let key: Buffer | undefined;
  if (/^[0-9a-fA-F]{64}$/.test(raw)) key = Buffer.from(raw, 'hex');
  else if (raw) key = Buffer.from(raw, 'base64');
  if (!key || key.length !== 32) {
    throw new Error('GITHUB_TOKEN_ENC_KEY must be 32 bytes (base64 or 64 hex chars)');
  }
  return key;
};

export const encryptSecret = (plain: string): string => {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getKey(), iv);
  const enc = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return ['v1', iv.toString('base64'), tag.toString('base64'), enc.toString('base64')].join('.');
};

export const decryptSecret = (payload: string): string => {
  const [v, iv, tag, data] = payload.split('.');
  if (v !== 'v1' || !iv || !tag || !data) throw new Error('Unsupported secret format');
  const decipher = crypto.createDecipheriv('aes-256-gcm', getKey(), Buffer.from(iv, 'base64'));
  decipher.setAuthTag(Buffer.from(tag, 'base64'));
  return Buffer.concat([decipher.update(Buffer.from(data, 'base64')), decipher.final()]).toString('utf8');
};

export const isEncryptionConfigured = (): boolean => {
  try { getKey(); return true; } catch { return false; }
};
