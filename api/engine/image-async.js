import { getEngineConfig, engineConfigMessage, isAllowedEngineMediaUrl, safeEngineDetail } from '../../server/engineShared.js';
import { isSameOrigin, readJson, sendJson } from '../../server/imageShared.js';

const engineConfig = getEngineConfig();


const RATE_WINDOW_MS = 60_000;
const RATE_LIMIT = 10;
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

export default async function handler(req, res) {
  if (req.method !== 'POST') return sendJson(res, 405, { error: 'Method tidak didukung.' });
  if (!isSameOrigin(req)) return sendJson(res, 403, { error: 'Permintaan lintas situs ditolak.' });
  if (!allowRequest(req)) return sendJson(res, 429, { error: 'Batas MUJABOT: maksimal 10 permintaan gambar per menit.' });

  const apiKey = engineConfig?.apiKey;
  if (!apiKey) return sendJson(res, 503, { error: engineConfigMessage() });

  try {
    const body = await readJson(req);
    const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
    const aspect = Number(body.aspect ?? 1);
    if (!prompt) return sendJson(res, 400, { error: 'Tuliskan prompt gambar terlebih dahulu.' });
    if (prompt.length > 4000) return sendJson(res, 400, { error: 'Prompt gambar maksimal 4.000 karakter.' });
    if (![1, 2, 5].includes(aspect)) return sendJson(res, 400, { error: 'Rasio Omni Flash Image harus 1 (1:1), 2 (16:9), atau 5 (9:16).' });

    // Public docs: POST /api/v1/api with mode=img, prompt, aspect.
    // This model is text-to-image only; reference images use Nano Banana Pro 2.1.
    const response = await fetch(`${engineConfig.baseUrl}/api/v1/api`, {
      method: 'POST',
      headers: { 'x-api-key': apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: 'img', prompt, aspect }),
      signal: AbortSignal.timeout(25_000),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || payload?.ok === false) {
      const detail = safeEngineDetail(payload);
      const message = response.status === 401 ? 'API Key MUJABOT ditolak.'
        : response.status === 402 ? 'Kredit MUJABOT tidak mencukupi untuk membuat gambar.'
          : response.status === 429 ? 'Batas permintaan tercapai. Tunggu sebelum mencoba lagi.'
            : safeEngineDetail(payload, `Layanan merespons HTTP ${response.status}.`);
      return sendJson(res, response.status || 502, { error: message, upstreamStatus: response.status || 502 });
    }
    if (!payload.job_id) return sendJson(res, 502, { error: 'MUJABOT AI Omni Flash tidak mengembalikan job_id.' });
    return sendJson(res, 202, {
      ok: true,
      jobId: payload.job_id,
      status: payload.status || 'queued',
      model: payload.model || 'omni_flash',
      modelLabel: payload.model_label || 'Omni Flash 1.2',
      downloadUrl: payload.download_url || `/api/v1/jobs/${payload.job_id}/download`,
      estimatedSeconds: payload.est_seconds ?? null,
      creditCost: payload.credit_cost ?? null,
      creditBalance: payload.credit_balance ?? null,
      resolution: payload.resolution || '1080p',
      aspect,
    });
  } catch (error) {
    return sendJson(res, error?.name === 'TimeoutError' ? 504 : 502, {
      error: error?.name === 'TimeoutError' ? 'Layanan tidak menerima permintaan gambar tepat waktu.' : 'Gagal menghubungi layanan gambar.',
    });
  }
}
