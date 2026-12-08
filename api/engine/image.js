import { getEngineConfig, engineConfigMessage, safeEngineDetail, encodeEngineMediaToken } from '../../server/engineShared.js';
import { isSameOrigin, parseImageDataUrl, readJson, sendJson } from '../../server/imageShared.js';

const engineConfig = getEngineConfig();

export const config = { maxDuration: 60 };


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

function providerError(status, payload) {
  const detail = safeEngineDetail(payload);
  if (status === 401) return 'API Key MUJABOT ditolak. Periksa MUJABOT_ENGINE_KEY di Vercel.';
  if (status === 402) return 'Kredit MUJABOT tidak mencukupi. Periksa saldo API MUJABOT AI.';
  if (status === 403) return 'API Key MUJABOT tidak memiliki izin untuk endpoint gambar.';
  if (status === 429) return 'Batas permintaan tercapai. Tunggu sebentar sebelum mencoba lagi.';
  if (status === 502) return typeof detail === 'string' ? detail.slice(0, 450) : 'Generasi MUJABOT AI gagal (HTTP 502). Kemungkinan prompt ditolak filter keamanan, engine sibuk, atau proses upstream timeout; dokumentasi menyatakan kredit dikembalikan jika generasi gagal.';
  if (status === 503) return 'Mesin gambar Nano Banana sedang tidak tersedia (HTTP 503). Informasi layanan menyatakan tidak ada kredit yang dipotong. Coba lagi beberapa saat atau pilih Omni Flash 1.2 · Image.';
  return safeEngineDetail(payload, `Layanan gambar merespons HTTP ${status}.`);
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
    const aspect = typeof body.aspect === 'string' ? body.aspect : 'auto';
    const allowedAspects = new Set(['auto', '1:1', '16:9', '9:16', '4:5', '5:4', '3:2', '2:3']);
    if (!prompt) return sendJson(res, 400, { error: 'Tuliskan prompt gambar terlebih dahulu.' });
    if (prompt.length > 4000) return sendJson(res, 400, { error: 'Prompt gambar maksimal 4.000 karakter.' });
    if (!allowedAspects.has(aspect)) return sendJson(res, 400, { error: 'Rasio gambar tidak valid.' });

    const image = parseImageDataUrl(body.imageDataUrl);
    const requestBody = {
      prompt,
      aspect,
      ...(image ? { images: [image.dataUrl] } : {}),
    };

    // Nano Banana Pro 2.1 is synchronous (~30–60s). MUJABOT AI documents HTTP 503
    // as a no-charge temporary engine outage, so retry only 503 responses.
    // Do not retry timeouts or 502 safety/generation failures to avoid duplicate work.
    let response;
    let payload = {};
    const retryDelays = [0, 1800, 4200];
    for (let attempt = 0; attempt < retryDelays.length; attempt += 1) {
      if (retryDelays[attempt]) await new Promise((resolve) => setTimeout(resolve, retryDelays[attempt]));
      response = await fetch(`${engineConfig.baseUrl}/api/v1/image`, {
        method: 'POST',
        headers: { 'x-api-key': apiKey, 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody),
        signal: AbortSignal.timeout(52_000),
      });
      payload = await response.json().catch(() => ({}));
      if (response.status !== 503 || attempt === retryDelays.length - 1) break;
    }
    if (!response.ok || payload?.ok === false) {
      const failureStatus = response.ok ? 502 : response.status;
      return sendJson(res, failureStatus, {
        error: providerError(failureStatus, payload),
        refunded: Boolean(payload?.refunded),
        noCharge: failureStatus === 503,
        upstreamStatus: response.status || 502,
        retryable: failureStatus === 503 || failureStatus === 429 || failureStatus === 502,
      });
    }

    const imageUrl = payload?.image?.url;
    if (typeof imageUrl !== 'string' || !/^https:\/\//i.test(imageUrl)) {
      return sendJson(res, 502, { error: 'Layanan tidak mengembalikan URL gambar HTTPS yang valid.' });
    }

    const mediaToken = encodeEngineMediaToken(imageUrl);
    return sendJson(res, 200, {
      ok: true,
      provider: 'mujabot-ai',
      model: payload.model || 'nano_banana_pro_2_1',
      modelLabel: payload.model_label || 'Nano Banana Pro 2.1',
      imageUrl: `/api/engine/image-download?token=${encodeURIComponent(mediaToken)}`,
      width: payload.image?.width ?? null,
      height: payload.image?.height ?? null,
      aspect: payload.aspect || aspect,
      creditCost: payload.credit_cost ?? null,
      balance: payload.balance ?? null,
    });
  } catch (error) {
    const timedOut = error?.name === 'TimeoutError' || error?.name === 'AbortError';
    return sendJson(res, timedOut ? 504 : 502, {
      error: timedOut
        ? 'Layanan belum menyelesaikan gambar dalam batas waktu server. Coba lagi; periksa riwayat/kredit sebelum mengirim ulang.'
        : 'Gagal menghubungi layanan gambar.',
    });
  }
}
