import { getEngineConfig, engineConfigMessage, safeEngineDetail } from '../../server/engineShared.js';
import { isSameOrigin, sendJson } from '../../server/imageShared.js';

const engineConfig = getEngineConfig();

export default async function handler(req, res) {
  if (req.method !== 'GET') return sendJson(res, 405, { error: 'Method tidak didukung.' });
  if (!isSameOrigin(req)) return sendJson(res, 403, { error: 'Permintaan lintas situs ditolak.' });

  const apiKey = engineConfig?.apiKey;
  if (!apiKey) {
    return sendJson(res, 200, { configured: false, reachable: false, status: 'not_set', error: engineConfigMessage() });
  }

  try {
    const response = await fetch(`${engineConfig.baseUrl}/api/v1/api/credit`, {
      headers: { 'x-api-key': apiKey },
      signal: AbortSignal.timeout(9_000),
    });
    const credit = await response.json().catch(() => ({}));

    if (response.status === 401) {
      return sendJson(res, 200, { configured: true, reachable: false, status: 'invalid_key', error: 'MUJABOT AI menolak API Key. Periksa token di Vercel.' });
    }

    const keyValid = response.ok && credit?.ok !== false;
    return sendJson(res, 200, {
      configured: true,
      reachable: keyValid,
      status: keyValid ? 'key_valid' : 'unavailable',
      credit: typeof credit?.credit === 'number' ? credit.credit : null,
      error: keyValid ? null : safeEngineDetail(credit, 'Layanan MUJABOT AI belum dapat memvalidasi API Key.'),
      note: 'Pemeriksaan ini hanya untuk koneksi layanan video; generator gambar MUJABOT menggunakan Replicate.',
    });
  } catch (error) {
    return sendJson(res, 200, {
      configured: true,
      reachable: false,
      status: 'unavailable',
      error: error?.name === 'TimeoutError' ? 'Pemeriksaan MUJABOT AI melewati batas waktu.' : 'Gagal memeriksa koneksi MUJABOT.',
    });
  }
}
