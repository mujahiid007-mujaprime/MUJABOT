import { isSameOrigin, parseImageDataUrl, readJson, safeErrorMessage, sendJson } from '../../imageShared.js';

const RATE_WINDOW_MS = 60_000;
const RATE_LIMIT = 12;
const rateBuckets = new Map();

function checkRateLimit(req) {
  const forwarded = String(req.headers['x-forwarded-for'] || 'unknown').split(',')[0].trim();
  const ip = forwarded || 'unknown';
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

const ALLOWED_ASPECTS = new Set(['auto', '1:1', '16:9', '9:16', '4:5', '5:4', '3:2', '2:3']);

function providerMessage(status, payload) {
  const detail = String(safeErrorMessage(payload, '') || '');
  if (status === 401) return 'Token Replicate ditolak. Periksa REPLICATE_API_TOKEN di Vercel.';
  if (status === 402) return 'Saldo atau billing Replicate tidak mencukupi. Periksa akun Replicate sebelum mencoba lagi.';
  if (status === 403) return 'Token Replicate tidak memiliki izin untuk menjalankan model gambar.';
  if (status === 404) return 'Model gambar Replicate tidak ditemukan atau tidak tersedia.';
  if (status === 422) return detail || 'Format permintaan tidak sesuai dengan model gambar.';
  if (status === 429) return 'Batas permintaan Replicate tercapai. Tunggu sebentar sebelum membuat gambar lagi.';
  return detail || `Replicate menolak permintaan (HTTP ${status}).`;
}

export default async function handler(req, res) {
  const startedAt = Date.now();
  if (req.method !== 'POST') return sendJson(res, 405, { error: 'Method tidak didukung.' });
  if (!isSameOrigin(req)) return sendJson(res, 403, { error: 'Permintaan lintas situs ditolak.' });
  if (!checkRateLimit(req)) return sendJson(res, 429, { error: 'Batas sementara tercapai: maksimal 12 permintaan gambar per menit.' });

  const token = process.env.REPLICATE_API_TOKEN;
  if (!token) return sendJson(res, 503, { error: 'REPLICATE_API_TOKEN belum dipasang pada Environment Variables Vercel.' });

  try {
    const body = await readJson(req);
    const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
    const aspect = typeof body.aspect === 'string' ? body.aspect : 'auto';
    const image = parseImageDataUrl(body.imageDataUrl);

    if (!prompt) return sendJson(res, 400, { error: 'Tuliskan prompt gambar terlebih dahulu.' });
    if (prompt.length > 8_000) return sendJson(res, 400, { error: 'Prompt gambar maksimal 8.000 karakter.' });
    if (!ALLOWED_ASPECTS.has(aspect)) return sendJson(res, 400, { error: 'Rasio gambar tidak valid.' });

    // Use one suitable model for each task. No provider cascade, no retry loop.
    const model = image
      ? 'black-forest-labs/flux-kontext-dev'
      : 'black-forest-labs/flux-schnell';

    const aspectRatio = image
      ? (['auto', ''].includes(aspect) ? 'match_input_image' : aspect)
      : (['auto', ''].includes(aspect) ? '1:1' : aspect);

    const input = image
      ? {
          prompt,
          input_image: image.dataUrl,
          aspect_ratio: aspectRatio,
          output_format: 'webp',
          output_quality: 85,
          go_fast: true,
          num_inference_steps: 20,
          guidance: 2.5,
        }
      : {
          prompt,
          aspect_ratio: aspectRatio,
          megapixels: '1',
          num_outputs: 1,
          output_format: 'webp',
          output_quality: 85,
          go_fast: true,
          num_inference_steps: 4,
        };

    console.info('[MUJABOT image] prediction submitted', {
      model,
      hasReference: Boolean(image),
      aspect: aspectRatio,
      promptLength: prompt.length,
    });

    const response = await fetch(`https://api.replicate.com/v1/models/${model}/predictions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        'Cancel-After': '120s',
      },
      body: JSON.stringify({ input }),
      signal: AbortSignal.timeout(15_000),
    });
    const payload = await response.json().catch(() => ({}));

    if (!response.ok) {
      console.warn('[MUJABOT image] Replicate rejected prediction', {
        status: response.status,
        model,
        elapsedMs: Date.now() - startedAt,
      });
      return sendJson(res, response.status, {
        error: providerMessage(response.status, payload),
        upstreamStatus: response.status,
        retryable: false,
      });
    }

    if (!payload.id) {
      return sendJson(res, 502, { error: 'Replicate tidak mengembalikan ID pekerjaan gambar.' });
    }

    return sendJson(res, 202, {
      ok: true,
      jobId: payload.id,
      model,
      status: payload.status || 'starting',
      message: 'Pekerjaan gambar diterima. MUJABOT sedang memeriksa hasil dari pekerjaan yang sama.',
    });
  } catch (error) {
    const timedOut = error?.name === 'TimeoutError' || error?.name === 'AbortError';
    console.error('[MUJABOT image] submit failed', {
      kind: timedOut ? 'timeout' : 'request_error',
      errorName: error?.name || 'Error',
      elapsedMs: Date.now() - startedAt,
    });
    return sendJson(res, timedOut ? 504 : 502, {
      error: timedOut
        ? 'Koneksi ke Replicate melewati batas 15 detik saat mengirim pekerjaan. Belum ada percobaan kedua yang dikirim.'
        : 'Gagal mengirim pekerjaan ke Replicate.',
      retryable: false,
    });
  }
}
