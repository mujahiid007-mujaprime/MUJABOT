import { getEngineConfig, engineConfigMessage, isAllowedEngineMediaUrl, safeEngineDetail } from '../../server/engineShared.js';
import { isSameOrigin, parseImageDataUrl, readJson, sendJson } from '../../server/imageShared.js';

const engineConfig = getEngineConfig();


const RATE_WINDOW_MS = 60_000;
const RATE_LIMIT = 8;
const buckets = new Map();

function allowRequest(req) {
  const ip = String(req.headers['x-forwarded-for'] || 'unknown').split(',')[0].trim();
  const now = Date.now();
  const current = buckets.get(ip);
  if (!current || now - current.startedAt >= RATE_WINDOW_MS) {
    buckets.set(ip, { startedAt: now, count: 1 });
    return true;
  }
  if (current.count >= RATE_LIMIT) return false;
  current.count += 1;
  return true;
}

function providerError(status, payload) {
  const detail = safeEngineDetail(payload);
  if (status === 401) return 'API Key MUJABOT ditolak. Periksa MUJABOT_ENGINE_KEY di Vercel.';
  if (status === 402) return 'Kredit MUJABOT tidak mencukupi untuk membuat video.';
  if (status === 403) return 'API Key MUJABOT tidak memiliki izin untuk model video.';
  if (status === 429) return 'Antrean atau batas permintaan sedang penuh. Tunggu sebelum mencoba lagi.';
  return safeEngineDetail(payload, `Layanan video merespons HTTP ${status}.`);
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return sendJson(res, 405, { error: 'Method tidak didukung.' });
  if (!isSameOrigin(req)) return sendJson(res, 403, { error: 'Permintaan lintas situs ditolak.' });
  if (!allowRequest(req)) return sendJson(res, 429, { error: 'Batas MUJABOT: maksimal 8 pengiriman video per menit.' });

  const apiKey = engineConfig?.apiKey;
  if (!apiKey) return sendJson(res, 503, { error: engineConfigMessage() });

  try {
    const body = await readJson(req);
    const mode = ['t2v', 'sfv', 'i2v'].includes(body.mode) ? body.mode : 't2v';
    const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
    const ratio = Number(body.ratio ?? 1);
    const resolution = Number(body.resolution ?? 720);
    const duration = Number(body.duration ?? 8);

    if (!prompt) return sendJson(res, 400, { error: 'Tuliskan prompt video terlebih dahulu.' });
    if (prompt.length > 4000) return sendJson(res, 400, { error: 'Prompt video maksimal 4.000 karakter.' });
    if (![1, 2].includes(ratio)) return sendJson(res, 400, { error: 'Rasio video harus landscape (1) atau portrait (2).' });
    if (![720, 1080].includes(resolution)) return sendJson(res, 400, { error: 'Resolusi harus 720p atau 1080p.' });
    if (!Number.isInteger(duration) || duration < 3 || duration > 15) return sendJson(res, 400, { error: 'Durasi video harus 3–15 detik.' });

    const image = parseImageDataUrl(body.imageDataUrl);
    if (mode === 't2v' && image) return sendJson(res, 400, { error: 'Mode Text-to-Video tidak menggunakan gambar referensi.' });
    if (mode !== 't2v' && !image) return sendJson(res, 400, { error: 'Mode ini membutuhkan satu gambar referensi.' });

    const requestBody = {
      model: 'omni_flash',
      mode,
      prompt,
      ratio,
      resolution,
      duration,
      ...(image ? { media: [image.dataUrl] } : {}),
    };

    const response = await fetch(`${engineConfig.baseUrl}/api/v1/api`, {
      method: 'POST',
      headers: { 'x-api-key': apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify(requestBody),
      signal: AbortSignal.timeout(25_000),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || payload?.ok === false) {
      return sendJson(res, response.status || 502, { error: providerError(response.status, payload) });
    }
    if (!payload.job_id) return sendJson(res, 502, { error: 'Layanan tidak mengembalikan job_id.' });

    return sendJson(res, 202, {
      ok: true,
      jobId: payload.job_id,
      status: payload.status || 'queued',
      mode: payload.mode || mode,
      model: payload.model || 'omni_flash',
      modelLabel: payload.model_label || 'Omni Flash 1.2',
      downloadUrl: payload.download_url || `/api/v1/jobs/${payload.job_id}/download`,
      estimatedSeconds: payload.est_seconds ?? null,
      creditCost: payload.credit_cost ?? null,
      creditBalance: payload.credit_balance ?? null,
      resolution: payload.resolution || resolution,
      ratio,
      duration,
    });
  } catch (error) {
    return sendJson(res, error?.name === 'TimeoutError' ? 504 : 502, {
      error: error?.name === 'TimeoutError' ? 'Layanan video belum menerima permintaan tepat waktu. Periksa status pekerjaan sebelum mengirim ulang.' : 'Gagal mengirim permintaan video.',
    });
  }
}
