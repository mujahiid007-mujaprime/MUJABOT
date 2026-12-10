const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function loadImage(dataUrl) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Gambar referensi tidak dapat dibaca oleh browser.'));
    image.src = dataUrl;
  });
}

/**
 * Prepare a compact reference image for Replicate.
 * Replicate recommends data URLs only for small files; keep the encoded image
 * below roughly 900 KB so requests stay quick and do not hit payload limits.
 */
export async function compressReferenceImage(image) {
  if (!image?.dataUrl || typeof image.dataUrl !== 'string') return null;

  const source = await loadImage(image.dataUrl);
  const sourceWidth = source.naturalWidth || source.width;
  const sourceHeight = source.naturalHeight || source.height;
  if (!sourceWidth || !sourceHeight) throw new Error('Dimensi gambar referensi tidak valid.');

  const maxDataUrlChars = 1_200_000;
  let maxDimension = Math.min(1280, Math.max(sourceWidth, sourceHeight));

  for (let attempt = 0; attempt < 4; attempt += 1) {
    const scale = Math.min(1, maxDimension / Math.max(sourceWidth, sourceHeight));
    const width = Math.max(1, Math.round(sourceWidth * scale));
    const height = Math.max(1, Math.round(sourceHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) throw new Error('Browser tidak mendukung kompresi gambar. Gunakan browser terbaru.');

    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, width, height);
    context.drawImage(source, 0, 0, width, height);

    const quality = attempt < 2 ? 0.78 : 0.68;
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
    if (!blob) throw new Error('Gagal mengompres gambar referensi. Coba unggah gambar lain.');

    if (blob.size <= Math.floor((maxDataUrlChars - 64) * 3 / 4)) {
      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(new Error('Gagal menyiapkan gambar referensi.'));
        reader.readAsDataURL(blob);
      });
      if (typeof dataUrl === 'string' && dataUrl.length <= maxDataUrlChars) return dataUrl;
    }

    maxDimension = Math.max(480, Math.floor(maxDimension * 0.78));
  }

  throw new Error('Gambar referensi masih terlalu besar setelah kompresi. Pilih gambar yang lebih kecil.');
}

function sanitizeGenerationPrompt(prompt = '') {
  return String(prompt || '')
    .replace(/\b(intimate|sensual|sexy|seductive|provocative|suggestive)\b/gi, 'professional')
    .replace(/\bhead[ -]and[ -]shoulders\b/gi, 'upper-body portrait')
    .replace(/\bclose[ -]?up\b/gi, 'upper-body portrait framing')
    .replace(/\b(erotic|nude|naked|lingerie|underwear|bikini|cleavage)\b/gi, 'fully clothed')
    .replace(/\b(teen|young girl|young boy|schoolgirl|schoolboy)\b/gi, 'adult person')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

async function readResponse(response) {
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(payload.error || payload.message || `Server MUJABOT merespons HTTP ${response.status}.`);
    error.status = response.status;
    error.code = payload.code || null;
    throw error;
  }
  return payload;
}

/**
 * Single-engine image generation:
 * - FLUX Schnell for text-to-image
 * - FLUX Kontext Dev for image-to-image
 *
 * It creates exactly one prediction. Polling checks that same prediction; it
 * never submits a second paid generation and never switches providers.
 */
export async function generateImageWithReplicate({ prompt, image, aspect = 'auto' }) {
  const trimmedPrompt = String(prompt || '').trim();
  if (!trimmedPrompt) throw new Error('Tuliskan prompt gambar terlebih dahulu.');

  const imageDataUrl = await compressReferenceImage(image);
  const cleanedPrompt = sanitizeGenerationPrompt(trimmedPrompt);

  const submitResponse = await fetch('/api/image/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      prompt: cleanedPrompt,
      imageDataUrl,
      aspect: aspect === 'match_input' ? 'auto' : aspect,
    }),
    signal: AbortSignal.timeout(20_000),
  });
  const job = await readResponse(submitResponse);
  if (!job.jobId) throw new Error('Server tidak mengembalikan ID pekerjaan gambar.');

  const startedAt = Date.now();
  const timeoutMs = 150_000;
  let pollDelay = 1_200;

  while (Date.now() - startedAt < timeoutMs) {
    await sleep(pollDelay);
    const params = new URLSearchParams({ jobId: job.jobId, model: job.model });
    const pollResponse = await fetch(`/api/image/poll?${params.toString()}`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(20_000),
    });
    const status = await readResponse(pollResponse);

    if (status.status === 'succeeded' && status.imageDataUrl) {
      return {
        imageUrl: status.imageDataUrl,
        model: job.model,
        elapsedMs: Date.now() - startedAt,
        jobId: job.jobId,
      };
    }
    if (status.status === 'failed') {
      const error = new Error(status.error || 'Replicate gagal membuat gambar.');
      error.status = status.statusCode || 502;
      throw error;
    }

    // Polling is a status check for the same job, not another image generation.
    pollDelay = Math.min(2_500, Math.round(pollDelay * 1.25));
  }

  const timeoutError = new Error(`Proses gambar belum selesai setelah 150 detik. Job ID: ${job.jobId}. MUJABOT tidak mengirim ulang permintaan agar tidak membuat tagihan ganda.`);
  timeoutError.status = 504;
  timeoutError.jobId = job.jobId;
  throw timeoutError;
}

/**
 * NexaBot Nano Banana Pro 2.1 uses a synchronous server-side endpoint.
 * The browser waits slightly longer than the Vercel function budget so that
 * the server can return a useful timeout response instead of aborting early.
 */
export async function generateImageWithNexaBot({ prompt, image, aspect = 'auto' }) {
  const trimmedPrompt = String(prompt || '').trim();
  if (!trimmedPrompt) throw new Error('Tuliskan prompt gambar terlebih dahulu.');
  if (trimmedPrompt.length > 4_000) throw new Error('Prompt Nano Banana maksimal 4.000 karakter.');

  const imageDataUrl = await compressReferenceImage(image);
  const startedAt = Date.now();
  const response = await fetch('/api/nexabot/image', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      prompt: trimmedPrompt,
      imageDataUrl,
      aspect: aspect === 'match_input' ? 'auto' : (aspect || 'auto'),
    }),
    signal: AbortSignal.timeout(280_000),
  });
  const payload = await readResponse(response);
  if (!payload.imageUrl) throw new Error('NexaBot tidak mengembalikan URL gambar.');

  return {
    imageUrl: payload.imageUrl,
    model: payload.model || 'nano_banana_pro_2_1',
    modelLabel: payload.modelLabel || 'Nano Banana Pro 2.1',
    elapsedMs: payload.elapsedMs || Date.now() - startedAt,
    creditCost: payload.creditCost,
    balance: payload.balance,
  };
}

export async function generateImageWithProvider({ provider = 'nexabot', prompt, image, aspect = 'auto' }) {
  if (provider === 'nexabot') {
    return generateImageWithNexaBot({ prompt, image, aspect });
  }
  if (provider === 'replicate') {
    return generateImageWithReplicate({ prompt, image, aspect });
  }
  throw new Error('Provider gambar tidak dikenali. Pilih NexaBot atau Replicate.');
}
