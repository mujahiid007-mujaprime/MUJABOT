import { isSameOrigin, sendJson } from '../../server/imageShared.js';

const BASE_URL = 'https://nexabot.id';

export default async function handler(req, res) {
  if (req.method !== 'GET') return sendJson(res, 405, { error: 'Method tidak didukung.' });
  if (!isSameOrigin(req)) return sendJson(res, 403, { error: 'Permintaan lintas situs ditolak.' });

  const apiKey = process.env.NEXA_API_KEY;
  if (!apiKey) {
    return sendJson(res, 200, { configured: false, reachable: false, status: 'not_set', error: 'NEXA_API_KEY belum dipasang di Vercel.' });
  }

  try {
    const headers = { 'x-api-key': apiKey };
    const [creditResponse, imageResponse] = await Promise.all([
      fetch(`${BASE_URL}/api/v1/api/credit`, { headers, signal: AbortSignal.timeout(9000) }),
      fetch(`${BASE_URL}/api/v1/image`, { headers, signal: AbortSignal.timeout(9000) }),
    ]);
    const [credit, image] = await Promise.all([
      creditResponse.json().catch(() => ({})),
      imageResponse.json().catch(() => ({})),
    ]);

    if (creditResponse.status === 401 || imageResponse.status === 401) {
      return sendJson(res, 200, { configured: true, reachable: false, status: 'invalid_key', error: 'Nexabot menolak API Key. Periksa token di Vercel.' });
    }
    const reachable = creditResponse.ok && credit?.ok !== false;
    return sendJson(res, 200, {
      configured: true,
      reachable,
      status: reachable ? 'active' : 'unavailable',
      credit: typeof credit?.credit === 'number' ? credit.credit : null,
      imageCreditCost: typeof image?.credit_cost === 'number' ? image.credit_cost : null,
      imageModel: image?.model_label || 'Nano Banana Pro 2.1',
      error: reachable ? null : 'Nexabot belum dapat dihubungi. Periksa koneksi atau dokumentasi API.',
    });
  } catch (error) {
    return sendJson(res, 200, {
      configured: true,
      reachable: false,
      status: 'unavailable',
      error: error?.name === 'TimeoutError' ? 'Pemeriksaan Nexabot melewati batas waktu.' : 'Gagal memeriksa koneksi Nexabot.',
    });
  }
}
