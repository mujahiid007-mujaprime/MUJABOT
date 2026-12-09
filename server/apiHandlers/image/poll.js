import { isSameOrigin, outputUrlToDataUrl, safeErrorMessage, sendJson } from '../../imageShared.js';

const ALLOWED_REPLICATE_MODELS = new Set([
  'black-forest-labs/flux-schnell',
  'black-forest-labs/flux-kontext-dev',
]);

export default async function handler(req, res) {
  if (req.method !== 'GET') return sendJson(res, 405, { error: 'Method tidak didukung.' });
  if (!isSameOrigin(req)) return sendJson(res, 403, { error: 'Permintaan lintas situs ditolak.' });

  const { jobId, model } = req.query || {};
  if (typeof jobId !== 'string' || !/^[a-zA-Z0-9_-]{8,100}$/.test(jobId)) {
    return sendJson(res, 400, { error: 'ID pekerjaan tidak valid.' });
  }
  if (!ALLOWED_REPLICATE_MODELS.has(model)) return sendJson(res, 400, { error: 'Model pekerjaan tidak dikenali.' });

  const token = process.env.REPLICATE_API_TOKEN;
  if (!token) return sendJson(res, 503, { error: 'REPLICATE_API_TOKEN belum dipasang pada Environment Variables Vercel.' });

  try {
    const response = await fetch(`https://api.replicate.com/v1/predictions/${encodeURIComponent(jobId)}`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
      signal: AbortSignal.timeout(12_000),
    });
    const result = await response.json().catch(() => ({}));

    if (!response.ok) {
      return sendJson(res, response.status, {
        error: safeErrorMessage(result, `Gagal memeriksa pekerjaan gambar (HTTP ${response.status}).`),
      });
    }

    if (result.status === 'failed' || result.status === 'canceled') {
      return sendJson(res, 200, {
        status: 'failed',
        statusCode: 502,
        error: safeErrorMessage({ error: result.error }, `Pekerjaan gambar ${result.status}.`),
      });
    }

    if (result.status !== 'succeeded') {
      return sendJson(res, 200, {
        status: result.status === 'starting' ? 'queued' : 'processing',
        logs: undefined,
      });
    }

    const output = Array.isArray(result.output) ? result.output[0] : result.output;
    if (typeof output !== 'string' || !/^https:\/\//i.test(output)) {
      return sendJson(res, 502, { error: 'Replicate menyelesaikan pekerjaan tetapi tidak mengembalikan URL gambar yang valid.' });
    }

    const imageDataUrl = await outputUrlToDataUrl(output, { Authorization: `Bearer ${token}` });
    return sendJson(res, 200, { status: 'succeeded', imageDataUrl });
  } catch (error) {
    const timedOut = error?.name === 'TimeoutError' || error?.name === 'AbortError';
    return sendJson(res, 502, {
      error: timedOut ? 'Pemeriksaan status atau pengambilan hasil gambar melewati batas waktu.' : 'Gagal mengambil status pekerjaan gambar.',
    });
  }
}
