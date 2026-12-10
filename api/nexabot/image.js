import {
  isSameOrigin,
  parseImageDataUrl,
  readJson,
  safeErrorMessage,
  sendJson,
} from '../../server/imageShared.js';

export const config = { maxDuration: 300 };

const NEXABOT_IMAGE_URL = 'https://nexabot.id/api/v1/image';
const MODEL = 'nano_banana_pro_2_1';
const ALLOWED_ASPECTS = new Set(['auto', '1:1', '16:9', '9:16', '4:5', '5:4', '3:2', '2:3']);
const RATE_WINDOW_MS = 60_000;
const RATE_LIMIT = 8;
const rateBuckets = new Map();

function checkRateLimit(req) {
  const ip = String(req.headers['x-forwarded-for'] || 'unknown').split(',')[0].trim() || 'unknown';
  const now = Date.now();
  const current = rateBuckets.get(ip);
  if (!current || now - current.startedAt >= RATE_WINDOW_MS) {
    rateBuckets.set(ip, { startedAt: now, count: 1 });
    return true;
  }
  if (current.count >= RATE_LIMIT) return false;
  current.count += 1;
  return true;
}

function providerError(status, payload) {
  const detail = safeErrorMessage(payload, '');
  if (status === 400 || status === 422) return detail || 'NexaBot menolak format prompt atau gambar. Periksa prompt dan gambar referensi.';
  if (status === 401) return 'NexaBot menolak API Key. Periksa NEXA_API_KEY di Vercel.';
  if (status === 402) return 'Kredit NexaBot tidak mencukupi. Periksa saldo akun NexaBot.';
  if (status === 403) return 'API Key NexaBot tidak memiliki izin untuk Nano Banana Pro 2.1.';
  if (status === 404) return 'Endpoint atau model Nano Banana Pro 2.1 tidak ditemukan pada akun NexaBot.';
  if (status === 413) return 'Gambar referensi terlalu besar. Coba unggah gambar yang lebih kecil.';
  if (status === 429) return 'Batas permintaan NexaBot tercapai. Tunggu sebentar sebelum mencoba lagi.';
  if (status === 503) return detail || 'Image engine NexaBot sedang sibuk. Coba lagi beberapa saat.';
  return detail || `NexaBot gagal memproses permintaan (HTTP ${status}).`;
}

function extractImageUrl(payload) {
  return payload?.image?.url
    || payload?.data?.image?.url
    || payload?.result?.image?.url
    || payload?.data?.url
    || payload?.image_url
    || payload?.url
    || null;
}

function isAllowedNexaBotUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:'
      && (url.hostname === 'nexabot.id' || url.hostname.endsWith('.nexabot.id'));
  } catch {
    return false;
  }
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export default async function handler(req, res) {
  const startedAt = Date.now();
  if (req.method !== 'POST') return sendJson(res, 405, { error: 'Method tidak didukung.' });
  if (!isSameOrigin(req)) return sendJson(res, 403, { error: 'Permintaan lintas situs ditolak.' });
  if (!checkRateLimit(req)) return sendJson(res, 429, { error: 'Batas sementara tercapai: maksimal 8 permintaan Nano Banana per menit.' });

  const apiKey = process.env.NEXA_API_KEY;
  if (!apiKey) {
    return sendJson(res, 503, {
      error: 'NEXA_API_KEY belum dipasang pada Environment Variables Vercel untuk Production.',
      code: 'NEXA_KEY_NOT_SET',
    });
  }

  try {
    const body = await readJson(req);
    const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
    const aspect = typeof body.aspect === 'string' ? body.aspect : 'auto';
    const reference = parseImageDataUrl(body.imageDataUrl);

    if (!prompt) return sendJson(res, 400, { error: 'Tuliskan prompt gambar terlebih dahulu.' });
    if (prompt.length > 4_000) return sendJson(res, 400, { error: 'Prompt Nano Banana maksimal 4.000 karakter.' });
    if (!ALLOWED_ASPECTS.has(aspect)) return sendJson(res, 400, { error: 'Rasio gambar tidak valid.' });

    const requestBody = {
      model: MODEL,
      prompt,
      aspect,
      ...(reference ? { images: [reference.dataUrl] } : {}),
    };

    console.info('[MUJABOT NexaBot] image request started', {
      model: MODEL,
      hasReference: Boolean(reference),
      referenceBytes: reference?.base64 ? Math.floor(reference.base64.length * 3 / 4) : 0,
      aspect,
      promptLength: prompt.length,
    });

    let upstream;
    let payload = {};
    // NexaBot documents HTTP 503 as non-billable. Only this explicit response
    // is retried; timeouts and ambiguous failures are never resubmitted.
    for (let attempt = 0; attempt < 3; attempt += 1) {
      upstream = await fetch(NEXABOT_IMAGE_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': apiKey,
        },
        body: JSON.stringify(requestBody),
        signal: AbortSignal.timeout(270_000),
      });
      payload = await upstream.json().catch(() => ({}));

      if (upstream.status !== 503 || attempt === 2 || Date.now() - startedAt > 18_000) break;
      await wait(500 * (attempt + 1));
    }

    if (!upstream?.ok) {
      const status = upstream?.status || 502;
      return sendJson(res, status >= 400 && status < 600 ? status : 502, {
        error: providerError(status, payload),
        upstreamStatus: status,
        retryable: status === 503 || status === 429,
      });
    }

    const imageUrl = extractImageUrl(payload);
    if (typeof imageUrl !== 'string' || !isAllowedNexaBotUrl(imageUrl)) {
      console.error('[MUJABOT NexaBot] successful response did not contain an allowed image URL', {
        hasImage: Boolean(payload?.image),
        model: payload?.model || MODEL,
      });
      return sendJson(res, 502, {
        error: 'NexaBot merespons sukses, tetapi URL gambar tidak ditemukan atau berasal dari domain yang tidak diizinkan.',
        code: 'NEXABOT_IMAGE_URL_MISSING',
      });
    }

    return sendJson(res, 200, {
      ok: true,
      provider: 'nexabot',
      model: payload?.model || MODEL,
      modelLabel: payload?.model_label || 'Nano Banana Pro 2.1',
      imageUrl,
      width: payload?.image?.width || payload?.width || null,
      height: payload?.image?.height || payload?.height || null,
      aspect: payload?.aspect || aspect,
      creditCost: payload?.credit_cost ?? null,
      balance: payload?.balance ?? null,
      elapsedMs: Date.now() - startedAt,
    });
  } catch (error) {
    const timedOut = error?.name === 'TimeoutError' || error?.name === 'AbortError';
    console.error('[MUJABOT NexaBot] image request failed', {
      kind: timedOut ? 'timeout' : 'request_error',
      errorName: error?.name || 'Error',
      elapsedMs: Date.now() - startedAt,
      timeoutMs: timedOut ? 270_000 : null,
    });
    return sendJson(res, timedOut ? 504 : 502, {
      error: timedOut
        ? 'NexaBot belum mengembalikan gambar dalam 270 detik. Permintaan tidak dikirim ulang otomatis agar tidak terjadi tagihan ganda. Periksa status/kredit NexaBot sebelum mencoba lagi.'
        : (error?.message || 'Gagal menghubungi NexaBot.'),
      code: timedOut ? 'NEXABOT_TIMEOUT' : 'NEXABOT_REQUEST_FAILED',
      retryable: false,
    });
  }
}
