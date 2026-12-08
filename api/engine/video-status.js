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
    const response = await fetch(`${engineConfig.baseUrl}/api/v1/jobs/${encodeURIComponent(jobId)}`, {
      headers: { 'x-api-key': apiKey },
      signal: AbortSignal.timeout(12_000),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || payload?.ok === false) {
      const message = response.status === 401
        ? 'API Key MUJABOT ditolak.'
        : response.status === 404
          ? 'Job ID tidak ditemukan atau sudah tidak tersedia.'
          : (safeEngineDetail(payload, `Gagal memeriksa job (HTTP ${response.status}).`));
      return sendJson(res, response.status || 502, { error: message });
    }
    if (!payload.job) return sendJson(res, 502, { error: 'Respons status pekerjaan tidak berisi objek job.' });
    const status = String(payload.job.status || 'queued').toLowerCase();
    const safeJob = {
      id: payload.job.id || jobId,
      status,
      mode: payload.job.mode,
      model_label: payload.job.model_label || 'Omni Flash 1.2',
      progress: status === 'queued' ? 'Menunggu antrean.' : status === 'processing' ? 'Video sedang diproses.' : status === 'done' ? 'Video selesai.' : 'Pekerjaan tidak dapat diselesaikan.',
      ...(payload.job.error ? { error: safeEngineDetail({ error: payload.job.error }, 'Video gagal diproses. Periksa prompt dan coba lagi.') } : {}),
    };
    return sendJson(res, 200, { ok: true, job: safeJob });
  } catch (error) {
    return sendJson(res, 502, { error: error?.name === 'TimeoutError' ? 'Pemeriksaan job MUJABOT AI melewati batas waktu.' : 'Gagal memeriksa status pekerjaan.' });
  }
}
