import { isSameOrigin, sendJson } from '../../server/imageShared.js';

export const config = { maxDuration: 30 };

function allowedImageUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:'
      && (url.hostname === 'nexabot.id' || url.hostname.endsWith('.nexabot.id'));
  } catch {
    return false;
  }
}

export default async function handler(req, res) {
  if (req.method !== 'GET') return sendJson(res, 405, { error: 'Method tidak didukung.' });
  if (!isSameOrigin(req)) return sendJson(res, 403, { error: 'Permintaan lintas situs ditolak.' });

  const imageUrl = typeof req.query?.url === 'string' ? req.query.url : '';
  if (!allowedImageUrl(imageUrl)) {
    return sendJson(res, 400, { error: 'URL gambar NexaBot tidak valid.' });
  }

  try {
    const response = await fetch(imageUrl, {
      cache: 'no-store',
      signal: AbortSignal.timeout(20_000),
    });
    if (!response.ok) {
      return sendJson(res, response.status, { error: `Gagal mengambil gambar dari NexaBot (HTTP ${response.status}).` });
    }

    const contentType = response.headers.get('content-type')?.split(';')[0] || 'image/png';
    if (!contentType.startsWith('image/')) {
      return sendJson(res, 415, { error: 'File dari NexaBot bukan format gambar.' });
    }

    const buffer = Buffer.from(await response.arrayBuffer());
    if (!buffer.length || buffer.length > 10 * 1024 * 1024) {
      return sendJson(res, 413, { error: 'Ukuran gambar hasil tidak valid atau melebihi 10 MB.' });
    }

    res.statusCode = 200;
    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Length', String(buffer.length));
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.setHeader('Content-Disposition', 'attachment; filename="mujabot-nanobanana-result"');
    return res.end(buffer);
  } catch (error) {
    const timedOut = error?.name === 'TimeoutError' || error?.name === 'AbortError';
    return sendJson(res, 502, {
      error: timedOut ? 'Pengambilan gambar hasil NexaBot melewati batas 20 detik.' : 'Gagal mengunduh gambar hasil NexaBot.',
    });
  }
}
