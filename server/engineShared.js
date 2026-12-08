import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

export function getEngineConfig() {
  const apiKey = process.env.MUJABOT_ENGINE_KEY;
  const rawBaseUrl = process.env.MUJABOT_ENGINE_BASE_URL;
  if (!apiKey || !rawBaseUrl) return null;

  try {
    const parsed = new URL(rawBaseUrl);
    if (parsed.protocol !== 'https:') return null;
    return { apiKey, baseUrl: parsed.origin };
  } catch {
    return null;
  }
}

export function engineConfigMessage() {
  return 'MUJABOT AI belum dikonfigurasi. Atur MUJABOT_ENGINE_KEY dan MUJABOT_ENGINE_BASE_URL pada Environment Variables Vercel.';
}

export function isAllowedEngineMediaUrl(value) {
  try {
    const config = getEngineConfig();
    if (!config) return false;
    const base = new URL(config.baseUrl);
    const url = new URL(value);
    return url.protocol === 'https:' && (
      url.hostname === base.hostname ||
      url.hostname.endsWith(`.${base.hostname}`)
    );
  } catch {
    return false;
  }
}

export function safeEngineDetail(payload, fallback = 'Layanan media tidak dapat memproses permintaan.') {
  const raw = payload?.error?.message
    || payload?.error?.detail
    || payload?.error
    || payload?.message
    || payload?.detail?.message
    || payload?.detail;
  const detail = typeof raw === 'string' ? raw : '';
  if (!detail) return fallback;
  if (/safety filter|blocked by safety|content policy|moderation|safety violation/i.test(detail)) {
    return 'Permintaan ditolak oleh filter keamanan model. Coba gunakan foto referensi lain atau instruksi visual yang lebih netral.';
  }
  if (/exhausted balance|user is locked|insufficient|not enough credits|quota exceeded|low balance|billing/i.test(detail)) {
    return 'Saldo atau kuota layanan tidak mencukupi untuk permintaan ini. Periksa billing akun provider.';
  }
  if (/rate.?limit|too many requests|concurrency/i.test(detail)) {
    return 'Batas permintaan sementara tercapai. Tunggu sebentar sebelum mencoba lagi.';
  }
  return detail.slice(0, 450);
}


function mediaTokenKey() {
  const config = getEngineConfig();
  if (!config?.apiKey) throw new Error('MUJABOT AI belum dikonfigurasi.');
  return createHash('sha256').update(config.apiKey).digest();
}

export function encodeEngineMediaToken(url) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', mediaTokenKey(), iv);
  const encrypted = Buffer.concat([cipher.update(String(url), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, encrypted]).toString('base64url');
}

export function decodeEngineMediaToken(token) {
  try {
    if (typeof token !== 'string' || token.length > 4096) return null;
    const bytes = Buffer.from(token, 'base64url');
    if (bytes.length < 29) return null;
    const iv = bytes.subarray(0, 12);
    const tag = bytes.subarray(12, 28);
    const encrypted = bytes.subarray(28);
    const decipher = createDecipheriv('aes-256-gcm', mediaTokenKey(), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}
