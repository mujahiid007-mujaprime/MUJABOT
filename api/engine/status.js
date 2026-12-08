import { getEngineConfig, engineConfigMessage, isAllowedEngineMediaUrl, safeEngineDetail } from '../../server/engineShared.js';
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
    const headers = { 'x-api-key': apiKey };
    const [creditResponse, imageResponse] = await Promise.all([
      fetch(`${engineConfig.baseUrl}/api/v1/api/credit`, { headers, signal: AbortSignal.timeout(9000) }),
      fetch(`${engineConfig.baseUrl}/api/v1/image`, { headers, signal: AbortSignal.timeout(9000) }),
    ]);
    const [credit, image] = await Promise.all([
      creditResponse.json().catch(() => ({})),
      imageResponse.json().catch(() => ({})),
    ]);

    if (creditResponse.status === 401 || imageResponse.status === 401) {
      return sendJson(res, 200, { configured: true, reachable: false, status: 'invalid_key', error: 'MUJABOT AI menolak API Key. Periksa token di Vercel.' });
    }
    const keyValid = creditResponse.ok && credit?.ok !== false;
    const imageModelInfoAvailable = imageResponse.ok && image?.ok !== false && image?.available === true;
    return sendJson(res, 200, {
      configured: true,
      reachable: keyValid,
      status: keyValid ? 'key_valid' : 'unavailable',
      credit: typeof credit?.credit === 'number' ? credit.credit : null,
      imageCreditCost: typeof image?.credit_cost === 'number' ? image.credit_cost : (typeof credit?.image_credit_cost === 'number' ? credit.image_credit_cost : null),
      imageModel: image?.model_label || 'Nano Banana Pro 2.1',
      imageModelAvailable: imageModelInfoAvailable,
      imageEngineLiveCheck: false,
      note: 'CONNECTED berarti token dan endpoint saldo diterima. Ini bukan tes generasi langsung; mesin gambar dapat sementara tidak tersedia saat request.',
      error: keyValid ? null : 'MUJABOT AI belum dapat memvalidasi API Key atau saldo. Periksa token dan koneksi API.',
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
