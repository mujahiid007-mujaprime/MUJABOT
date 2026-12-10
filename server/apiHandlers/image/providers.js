import { sendJson } from '../../imageShared.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') return sendJson(res, 405, { error: 'Method tidak didukung.' });
  return sendJson(res, 200, {
    providers: {
      replicate: Boolean(process.env.REPLICATE_API_TOKEN),
      nexabot: Boolean(process.env.NEXA_API_KEY),
    },
    engine: {
      configured: Boolean(process.env.MUJABOT_ENGINE_KEY && process.env.MUJABOT_ENGINE_BASE_URL),
    },
    note: 'CONFIGURED hanya menandakan secret tersedia di Vercel; saldo, validitas token, dan ketersediaan model diperiksa saat pekerjaan benar-benar dikirim. NexaBot Nano Banana memakai endpoint sinkron dan satu permintaan gambar per klik.',
  });
}
