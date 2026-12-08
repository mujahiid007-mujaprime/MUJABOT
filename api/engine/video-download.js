import { getEngineConfig, engineConfigMessage, isAllowedEngineMediaUrl, safeEngineDetail } from '../../server/engineShared.js';
import { isSameOrigin, sendJson } from '../../server/imageShared.js';

const engineConfig = getEngineConfig();



export default async function handler(req, res) {
  if (req.method !== 'GET') return sendJson(res, 405, { error: 'Method tidak didukung.' });
  if (!isSameOrigin(req)) return sendJson(res, 403, { error: 'Permintaan lintas situs ditolak.' });
  const jobId = req.query?.id;
  if (typeof jobId !== 'string' || !/^[a-zA-Z0-9_-]{6,100}$/.test(jobId)) {
    return sendJson(res, 400, { error: 'Job ID tidak valid.' });
  }
  const apiKey = engineConfig?.apiKey;
  if (!apiKey) return sendJson(res, 503, { error: engineConfigMessage() });

  try {
    const headers = { 'x-api-key': apiKey };
    if (typeof req.headers.range === 'string') headers.Range = req.headers.range;
    const upstream = await fetch(`${engineConfig.baseUrl}/api/v1/jobs/${encodeURIComponent(jobId)}/download`, {
      headers,
      redirect: 'follow',
      signal: AbortSignal.timeout(55_000),
    });
    if (!upstream.ok) {
      const payload = await upstream.json().catch(() => ({}));
      return sendJson(res, upstream.status, {
        error: safeEngineDetail(payload, `File video belum dapat diunduh (HTTP ${upstream.status}).`),
      });
    }

    res.statusCode = upstream.status;
    res.setHeader('Content-Type', upstream.headers.get('content-type') || 'video/mp4');
    res.setHeader('Content-Disposition', `${req.query?.inline === '1' ? 'inline' : 'attachment'}; filename="mujabot-video-${jobId}.mp4"`);
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Accept-Ranges', upstream.headers.get('accept-ranges') || 'bytes');
    const contentLength = upstream.headers.get('content-length');
    const contentRange = upstream.headers.get('content-range');
    if (contentLength) res.setHeader('Content-Length', contentLength);
    if (contentRange) res.setHeader('Content-Range', contentRange);
    if (!upstream.body) return res.end();

    // Stream the MP4 through Vercel without exposing the MUJABOT AI API key.
    for await (const chunk of upstream.body) {
      if (res.destroyed) break;
      res.write(Buffer.from(chunk));
    }
    if (!res.writableEnded) res.end();
  } catch (error) {
    if (!res.headersSent) return sendJson(res, 502, { error: error?.name === 'TimeoutError' ? 'Pengunduhan video melewati batas waktu.' : 'Gagal mengambil file video.' });
    if (!res.writableEnded) res.end();
  }
}
