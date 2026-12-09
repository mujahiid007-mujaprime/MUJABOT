import { generateImage } from './gemini.js';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function loadImage(dataUrl) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Gambar referensi tidak dapat dibaca oleh browser.'));
    image.src = dataUrl;
  });
}

export async function compressReferenceImage(image) {
  if (!image?.dataUrl || typeof image.dataUrl !== 'string') return null;

  const source = await loadImage(image.dataUrl);
  const sourceWidth = source.naturalWidth || source.width;
  const sourceHeight = source.naturalHeight || source.height;
  if (!sourceWidth || !sourceHeight) {
    throw new Error('Dimensi gambar referensi tidak valid.');
  }

  const maxDataUrlChars = 1_400_000;
  const maxBlobBytes = Math.floor((maxDataUrlChars - 64) * 3 / 4);
  let maxDimension = Math.min(1600, Math.max(sourceWidth, sourceHeight));

  for (let resizeAttempt = 0; resizeAttempt < 7; resizeAttempt += 1) {
    const scale = Math.min(1, maxDimension / Math.max(sourceWidth, sourceHeight));
    const width = Math.max(1, Math.round(sourceWidth * scale));
    const height = Math.max(1, Math.round(sourceHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) {
      throw new Error('Browser tidak mendukung kompresi gambar. Coba gunakan browser terbaru.');
    }

    // Flatten transparent images onto white before JPEG encoding.
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, width, height);
    context.drawImage(source, 0, 0, width, height);

    for (const quality of [0.86, 0.78, 0.70, 0.62, 0.54]) {
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
      if (!blob) throw new Error('Gagal mengompres gambar referensi. Coba unggah gambar lain.');
      if (blob.size > maxBlobBytes) continue;

      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(new Error('Gagal menyiapkan gambar referensi.'));
        reader.readAsDataURL(blob);
      });

      if (typeof dataUrl === 'string' && dataUrl.length <= maxDataUrlChars) {
        return dataUrl;
      }
    }

    maxDimension = Math.max(480, Math.floor(maxDimension * 0.82));
  }

  throw new Error('Gambar referensi masih terlalu besar setelah kompresi. Pilih gambar dengan resolusi lebih rendah.');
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
    throw error;
  }
  return payload;
}

export async function generateImageWithProvider({ provider, model, apiKey, prompt, image, aspect = 'auto' }) {
  if (!prompt?.trim()) throw new Error('Tuliskan prompt gambar terlebih dahulu.');
  const cleanedPrompt = sanitizeGenerationPrompt(prompt);
  if (provider === 'gemini') return generateImage(apiKey, model || 'gemini-3.1-flash-image-preview', cleanedPrompt, image, aspect);
  if (!['fal', 'replicate', 'huggingface', 'nexrouter', 'engine'].includes(provider)) throw new Error('Penyedia gambar tidak dikenal.');

  const imageDataUrl = await compressReferenceImage(image);
  if (provider === 'engine') {
    if (model === 'omni_flash_img') {
      if (image) throw new Error('Omni Flash Image hanya mendukung prompt teks. Pilih Nano Banana Pro 2.1 untuk foto referensi.');
      const submitResponse = await fetch('/api/engine/image-async', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: cleanedPrompt, aspect: aspect === '16:9' ? 2 : aspect === '9:16' ? 5 : 1 }),
      });
      const submitted = await readResponse(submitResponse);
      if (!submitted.jobId) throw new Error('MUJABOT Engine Omni Flash tidak mengembalikan job_id.');
      const startedAt = Date.now();
      while (Date.now() - startedAt < 8 * 60 * 1000) {
        await sleep(3000);
        const pollResponse = await fetch(`/api/engine/job-status?id=${encodeURIComponent(submitted.jobId)}`, { cache: 'no-store' });
        const statusPayload = await readResponse(pollResponse);
        const job = statusPayload.job;
        if (!job) throw new Error('Respons status MUJABOT Engine tidak berisi data job.');
        if (job.status === 'done') return `/api/engine/image-async-download?id=${encodeURIComponent(submitted.jobId)}&inline=1`;
        if (job.status === 'failed') throw new Error(job.error || 'MUJABOT Engine Omni Flash gagal membuat gambar.');
      }
      throw new Error(`Pembuatan gambar Omni Flash masih berjalan. Job ID: ${submitted.jobId}. Coba periksa kembali beberapa saat lagi.`);
    }
    const response = await fetch('/api/engine/image', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: cleanedPrompt, imageDataUrl, aspect: aspect === 'match_input' ? 'auto' : aspect || 'auto' }),
    });
    const payload = await readResponse(response);
    if (!payload.imageUrl) throw new Error('MUJABOT Engine tidak mengembalikan URL gambar.');
    return payload.imageUrl;
  }
  if (provider === 'nexrouter') {
    if (!model?.trim()) throw new Error('Masukkan ID model gambar NexRouter dari katalog model akunmu.');
    const response = await fetch('/api/image/nexrouter', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: model.trim(), prompt: cleanedPrompt, imageDataUrl, aspect }),
    });
    const payload = await readResponse(response);
    if (!payload.imageDataUrl) throw new Error('NexRouter tidak mengembalikan gambar.');
    return payload.imageDataUrl;
  }
  if (provider === 'huggingface') {
    const response = await fetch('/api/image/huggingface', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, prompt: cleanedPrompt, imageDataUrl, aspect }),
    });
    const payload = await readResponse(response);
    if (!payload.imageDataUrl) throw new Error('Hugging Face tidak mengembalikan gambar.');
    return payload.imageDataUrl;
  }
  const submitResponse = await fetch('/api/image/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ provider, model, prompt: cleanedPrompt, imageDataUrl, aspect }),
  });
  const job = await readResponse(submitResponse);
  if (!job.jobId) throw new Error('Server tidak mengembalikan ID pekerjaan gambar.');

  const startedAt = Date.now();
  const timeoutMs = 180_000;
  while (Date.now() - startedAt < timeoutMs) {
    await sleep(1600);
    const params = new URLSearchParams({ provider, jobId: job.jobId });
    if (model) params.set('model', model);
    const pollResponse = await fetch(`/api/image/poll?${params.toString()}`, { cache: 'no-store' });
    const status = await readResponse(pollResponse);
    if (status.status === 'succeeded' && status.imageDataUrl) return status.imageDataUrl;
    if (status.status === 'failed') throw new Error(status.error || 'Pembuatan gambar gagal.');
  }
  throw new Error('Proses gambar masih berjalan terlalu lama. Coba periksa kembali beberapa saat lagi.');
}

function fallbackEligible(error) {
  const message = String(error?.message || error || '').toLowerCase();
  // A timeout may mean the provider already accepted and charged the request.
  // Do not launch another paid generation in that ambiguous state.
  if (/timed?\s*out|timeout|melewati batas waktu|terlalu lama|masih berjalan/.test(message) || error?.status === 504) return false;
  const status = Number(error?.status || 0);
  if ([400, 401, 402, 403, 404, 409, 413, 422, 429, 500, 502, 503].includes(status)) return true;
  return /safety|filter keamanan|moderation|blocked|content policy|saldo|credit|balance|billing|quota|kuota|rate.?limit|429|503|401|402|403|404|unavailable|not available|not found|unsupported|invalid input|ditolak|menolak|kredit|exhausted|user is locked|provider.*gagal|model.*tidak tersedia/.test(message);
}

function pickNexRouterImageModel(models = [], needsReference = false) {
  if (!Array.isArray(models) || models.length === 0) return '';
  const preferred = needsReference
    ? models.find((id) => /(edit|kontext|image-to-image|img2img)/i.test(id))
      || models.find((id) => /(flux|seedream|nano|banana|image)/i.test(id))
    : models.find((id) => /(flux|seedream|nano|banana|image)/i.test(id));
  return preferred || models[0] || '';
}

/**
 * Generate with the selected provider first, then try configured image-to-image
 * providers after a clear provider rejection (moderation, billing, quota, etc.).
 * Timeouts are deliberately not retried to avoid duplicate paid generations.
 */
export async function generateImageWithFallback({
  provider,
  model,
  apiKey,
  prompt,
  image,
  aspect = 'auto',
  providerStatus = {},
  nexrouterModels = [],
}) {
  const needsReference = Boolean(image);
  const primary = { provider, model };
  const alternatives = [
    { provider: 'replicate', model: needsReference ? 'black-forest-labs/flux-kontext-pro' : 'black-forest-labs/flux-schnell' },
    { provider: 'huggingface', model: needsReference ? 'black-forest-labs/FLUX.2-dev' : 'black-forest-labs/FLUX.1-schnell' },
    { provider: 'nexrouter', model: pickNexRouterImageModel(nexrouterModels, needsReference) },
    { provider: 'engine', model: needsReference ? 'nano_banana_pro_2_1' : 'omni_flash_img' },
    { provider: 'fal', model: 'blackforestlabs/flux-3/klein' },
  ];
  const isConfigured = (candidate) => candidate.provider === 'gemini'
    ? Boolean(apiKey)
    : Boolean(providerStatus?.[candidate.provider]);
  const attempts = [primary, ...alternatives]
    .filter((candidate) => candidate.provider && candidate.model !== undefined)
    .filter((candidate) => candidate.provider !== 'nexrouter' || Boolean(candidate.model))
    .filter((candidate) => !(needsReference && candidate.provider === 'engine' && candidate.model === 'omni_flash_img'))
    .filter((candidate) => isConfigured(candidate))
    .filter((candidate, index, all) => all.findIndex((item) => item.provider === candidate.provider && item.model === candidate.model) === index);

  const failures = [];
  for (let index = 0; index < attempts.length; index += 1) {
    const candidate = attempts[index];
    try {
      const imageUrl = await generateImageWithProvider({
        provider: candidate.provider,
        model: candidate.model,
        apiKey,
        prompt,
        image,
        aspect,
      });
      return {
        imageUrl,
        provider: candidate.provider,
        model: candidate.model,
        usedFallback: candidate.provider !== primary.provider || candidate.model !== primary.model,
        failedAttempts: failures,
      };
    } catch (error) {
      const message = error?.message || 'Permintaan gambar gagal.';
      failures.push({ provider: candidate.provider, message });
      if (!fallbackEligible(error) || index === attempts.length - 1) break;
    }
  }

  if (failures.length <= 1) throw new Error(failures[0]?.message || 'Tidak ada penyedia gambar yang dikonfigurasi.');
  const [first, ...rest] = failures;
  const details = rest.map((item) => `${item.provider}: ${item.message}`).join('\n');
  throw new Error(`Mesin utama (${first.provider}) gagal: ${first.message}\nMesin alternatif juga gagal:\n${details}`);
}
