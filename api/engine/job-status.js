import { getEngineConfig, engineConfigMessage, isAllowedEngineMediaUrl, safeEngineDetail } from '../../server/engineShared.js';
import { isSameOrigin, sendJson } from '../../server/imageShared.js';

const engineConfig = getEngineConfig();



export default async function handler(req, res) {
  if (req.method !== 'GET') return sendJson(res, 405, { error: 'Method tidak didukung.' });
  if (!isSameOrigin(req)) return sendJson(res, 403, { error: 'Permintaan lintas situs ditolak.' });
  const jobId = req.query?.id;
  if (typeof jobId !== 'string' || !/^[a-zA-Z0-9_-]{6,100}$/.test(jobId)) return sendJson(res, 400, { error: 'Job ID tidak valid.' });
  const apiKey = engineConfig?.apiKey;
  if (!apiKey) return sendJson(res, 503, { error: engineConfigMessage() });

  try {
    const response = await fetch(`${engineConfig.baseUrl}/api/v1/jobs/${encodeURIComponent(jobId)}`, {
      headers: { 'x-api-key': apiKey },
      signal: AbortSignal.timeout(12_000),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || payload?.ok === false) {
      const detail = safeEngineDetail(payload);
      return sendJson(res, response.status || 502, {
        error: response.status === 401 ? 'API Key MUJABOT ditolak.' : typeof detail === 'string' ? detail.slice(0, 450) : `Gagal memeriksa job (HTTP ${response.status}).`,
      });
    }
    if (!payload.job) return sendJson(res, 502, { error: 'Respons status pekerjaan tidak berisi objek job.' });
    const status = String(payload.job.status || 'queued').toLowerCase();
    const safeJob = {
      id: payload.job.id || jobId,
      status,
      ...(payload.job.error ? { error: safeEngineDetail({ error: payload.job.error }, 'Gambar gagal diproses. Coba prompt lain.') } : {}),
    };
    return sendJson(res, 200, { ok: true, job: safeJob });
  } catch (error) {
    return sendJson(res, 502, { error: error?.name === 'TimeoutError' ? 'Pemeriksaan job MUJABOT AI melewati batas waktu.' : 'Gagal memeriksa status pekerjaan.' });
  }
}
