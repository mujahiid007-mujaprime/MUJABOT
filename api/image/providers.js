import { sendJson } from '../../server/imageShared.js';

export default function handler(req, res) {
  if (req.method !== 'GET') return sendJson(res, 405, { error: 'Method tidak didukung.' });
  return sendJson(res, 200, {
    providers: {
      fal: Boolean(process.env.FAL_KEY),
      replicate: Boolean(process.env.REPLICATE_API_TOKEN),
      huggingface: Boolean(process.env.HUGGINGFACE_API_TOKEN),
      gemini: Boolean(process.env.GEMINI_API_KEY),
    },
    note: 'Status hanya menunjukkan apakah secret tersedia di environment server, bukan validitas atau sisa saldo akun.',
  });
}
