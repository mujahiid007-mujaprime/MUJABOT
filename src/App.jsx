import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import JSZip from 'jszip';
import {
  AudioLines, ArrowDownToLine, ArrowLeft, ArrowRight, Check, CheckCircle2,
  ChevronDown, Clipboard, Copy, Download, Eye, EyeOff, FileImage, ImagePlus,
  KeyRound, Layers, LoaderCircle, Menu, MessageSquareText, Mic2, Plus, RefreshCw,
  ScanText, Settings, ShieldCheck, Sparkles, Trash2, Upload, Volume2, X,
  Zap, WandSparkles, XCircle, Video, Film,
} from 'lucide-react';
import {
  generateAutoScript, generateDescription, generateElevenLabsSpeech,
  generateGeminiSpeech, generateText, planPoses, testElevenLabsKey, testGeminiKey,
} from './lib/gemini.js';
import { createObjectUrl, downloadBlob, pcmToWavBlob, revokeObjectUrl } from './lib/audio.js';
import { compressReferenceImage as compressReferenceImageForVideo, generateImageWithProvider } from './lib/imageProviders.js';

const STORAGE = {
  gemini: 'gemini_api_key',
  eleven: 'elevenlabs_api_key',
  voices: 'elevenlabs_custom_voices',
};

const NAV_ITEMS = [
  { id: 'video', label: 'Generate Video', subtitle: 'AI video studio', icon: Video },
  { id: 'generate', label: 'Generate Gambar', subtitle: 'Fast image generation', icon: ImagePlus },
  { id: 'pose', label: 'Generate Gambar dan Deskripsi', subtitle: 'Multi-angle image + prompt', icon: Layers },
  { id: 'description', label: 'Generate Gambar to Deskripsi', subtitle: 'Image to prompt', icon: ScanText },
  { id: 'tts', label: 'Generate Suara', subtitle: 'AI voice studio', icon: AudioLines },
  { id: 'ai-tools', label: 'Generate AI Lainnya', subtitle: 'Writer, caption, ide & prompt', icon: MessageSquareText },
];
const IMAGE_ASPECT_OPTIONS = [
  { value: 'auto', label: 'Auto' },
  { value: 'match_input', label: 'Ikuti rasio gambar referensi' },
  { value: '1:1', label: 'Square · 1:1' },
  { value: '4:5', label: 'Portrait · 4:5' },
  { value: '2:3', label: 'Portrait · 2:3' },
  { value: '9:16', label: 'Portrait · 9:16' },
  { value: '5:4', label: 'Landscape · 5:4' },
  { value: '3:2', label: 'Landscape · 3:2' },
  { value: '16:9', label: 'Landscape · 16:9' },
];

const IMAGE_PROVIDER_OPTIONS = [
  { value: 'nexabot', label: 'NexaBot · Nano Banana Pro 2.1' },
  { value: 'replicate', label: 'Replicate · FLUX' },
];

const GEMINI_VOICES = ['Zephyr', 'Puck', 'Charon', 'Kore', 'Fenrir', 'Aoede', 'Leda', 'Orus', 'Callirrhoe', 'Autonoe', 'Enceladus', 'Iapetus'];
const ELEVEN_VOICES = [
  { name: 'George', id: 'JBFqnCBsd6RMkjVDRZzb', detail: 'Natural · Multilingual' },
  { name: 'Rachel', id: '21m00Tcm4TlvDq8ikWAM', detail: 'Calm · Narration' },
  { name: 'Adam', id: 'pNInz6obpgDQGcFmaJgB', detail: 'Deep · Storytelling' },
  { name: 'Antoni', id: 'ErXwobaYiN019PkySvjV', detail: 'Warm · Conversational' },
  { name: 'Bella', id: 'EXAVITQu4vr4xnSDxMaL', detail: 'Soft · Clear' },
  { name: 'Josh', id: 'TxGEqnHWrfWFTfGW9XjX', detail: 'Bright · Energetic' },
  { name: 'Arnold', id: 'VR6AewLTigWG4xSOukaG', detail: 'Bold · Character' },
];

function readStorage(key, fallback = '') {
  try {
    const value = localStorage.getItem(key);
    return value === null ? fallback : value;
  } catch { return fallback; }
}

function writeStorage(key, value) {
  try { localStorage.setItem(key, value); } catch { /* storage may be disabled */ }
}

function safeJson(key, fallback) {
  try { return JSON.parse(readStorage(key, JSON.stringify(fallback))); } catch { return fallback; }
}

function makeId() {
  return globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function formatBytes(bytes = 0) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function imageFromFile(file) {
  return new Promise((resolve, reject) => {
    if (!file || !['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      reject(new Error('Gunakan file PNG, JPG, atau WEBP.'));
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      reject(new Error('Ukuran gambar maksimal 20 MB.'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => resolve({ dataUrl: reader.result, name: file.name || 'clipboard-image', size: file.size, mimeType: file.type });
    reader.onerror = () => reject(new Error('Gagal membaca gambar. Coba pilih file lain.'));
    reader.readAsDataURL(file);
  });
}


function downloadDataUrl(dataUrl, filename) {
  const [meta, base64] = dataUrl.split(',');
  const mime = meta.match(/data:([^;]+)/)?.[1] || 'image/png';
  const extension = mime === 'image/jpeg' ? 'jpg' : mime === 'image/webp' ? 'webp' : 'png';
  const safeFilename = filename.replace(/\.(png|jpe?g|webp)$/i, `.${extension}`);
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  downloadBlob(new Blob([bytes], { type: mime }), safeFilename);
}


async function imageOutputToBlob(output) {
  if (typeof output !== 'string' || !output) throw new Error('Gambar hasil tidak tersedia.');
  if (output.startsWith('data:')) {
    const response = await fetch(output);
    if (!response.ok) throw new Error('Gambar hasil tidak dapat dibaca.');
    return response.blob();
  }
  if (/^https:\/\//i.test(output)) {
    let downloadUrl = output;
    try {
      const parsed = new URL(output);
      if (parsed.hostname === 'nexabot.id' || parsed.hostname.endsWith('.nexabot.id')) {
        downloadUrl = `/api/nexabot/image-download?url=${encodeURIComponent(output)}`;
      }
    } catch { /* keep the original URL and let fetch report the error */ }
    const response = await fetch(downloadUrl, { mode: 'cors', cache: 'no-store' });
    if (!response.ok) {
      const detail = await response.json().catch(() => ({}));
      throw new Error(detail.error || 'Gambar hasil tidak dapat diunduh.');
    }
    return response.blob();
  }
  throw new Error('Format gambar hasil tidak dikenali.');
}

async function imageBlobToPng(blob) {
  if (blob.type === 'image/png') return blob;
  if (typeof createImageBitmap !== 'function') throw new Error('Browser tidak mendukung konversi PNG. Gunakan Chrome atau Edge terbaru.');
  const bitmap = await createImageBitmap(blob);
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const context = canvas.getContext('2d');
  if (!context) {
    bitmap.close?.();
    throw new Error('Gagal menyiapkan kanvas PNG.');
  }
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0);
  bitmap.close?.();
  const png = await new Promise((resolve, reject) => {
    canvas.toBlob((value) => value ? resolve(value) : reject(new Error('Gagal mengonversi gambar ke PNG.')), 'image/png');
  });
  return png;
}

async function downloadImageOutput(output, filename) {
  const blob = await imageOutputToBlob(output);
  const png = await imageBlobToPng(blob);
  downloadBlob(png, filename.replace(/\.(jpe?g|webp)$/i, '.png').replace(/\.[^.]+$/, '.png'));
}

function GlassCard({ children, className = '', ...props }) {
  return <section className={`glass-panel rounded-[28px] ${className}`} {...props}>{children}</section>;
}

function SectionHeading({ eyebrow, title, description, action }) {
  return (
    <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        {eyebrow && <div className="mb-2 flex items-center gap-2 text-[10px] font-extrabold uppercase tracking-[.22em] text-emerald-300/75"><span className="h-1.5 w-1.5 rounded-full bg-lime-300 shadow-[0_0_12px_rgba(163,230,53,.8)]" />{eyebrow}</div>}
        <h2 className="font-display text-2xl font-bold tracking-tight text-white sm:text-[28px]">{title}</h2>
        {description && <p className="mt-1.5 max-w-2xl text-sm leading-6 text-emerald-50/50">{description}</p>}
      </div>
      {action}
    </div>
  );
}

function ToastStack({ toasts, removeToast }) {
  return (
    <div className="fixed bottom-4 right-4 z-[100] flex w-[min(92vw,360px)] flex-col gap-2">
      {toasts.map((toast) => (
        <div key={toast.id} className="toast glass-panel flex items-center gap-3 rounded-2xl bg-neutral-950/75 px-4 py-3 shadow-2xl">
          {toast.type === 'error' ? <XCircle size={18} className="shrink-0 text-rose-300" /> : <CheckCircle2 size={18} className="shrink-0 text-emerald-300" />}
          <p className="flex-1 text-sm text-white/90">{toast.message}</p>
          <button onClick={() => removeToast(toast.id)} className="rounded-lg p-1 text-white/40 hover:bg-white/10 hover:text-white" aria-label="Tutup notifikasi"><X size={15} /></button>
        </div>
      ))}
    </div>
  );
}

function UniversalImageInput({ image, onChange, title = 'Gambar referensi', description = 'Unggah, tarik file, atau paste gambar dari clipboard' }) {
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef(null);

  const loadFile = useCallback(async (file) => {
    if (!file) return;
    setBusy(true);
    try { onChange(await imageFromFile(file)); }
    catch (error) { window.dispatchEvent(new CustomEvent('mujabot-toast', { detail: { message: error.message, type: 'error' } })); }
    finally { setBusy(false); }
  }, [onChange]);

  useEffect(() => {
    const handlePaste = (event) => {
      const items = Array.from(event.clipboardData?.items || []);
      const imageItem = items.find((item) => item.kind === 'file' && item.type.startsWith('image/'));
      if (imageItem) {
        const file = imageItem.getAsFile();
        if (file) {
          event.preventDefault();
          loadFile(file);
        }
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [loadFile]);

  const onDrop = (event) => {
    event.preventDefault();
    setDragging(false);
    loadFile(event.dataTransfer.files?.[0]);
  };

  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-3">
        <label className="text-sm font-bold text-white/85">{title}</label>
        {image && <span className="rounded-full border border-emerald-400/20 bg-emerald-400/10 px-2.5 py-1 text-[10px] font-semibold text-emerald-200">{formatBytes(image.size)}</span>}
      </div>
      <div
        onClick={() => !image && fileRef.current?.click()}
        onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
        onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false); }}
        onDrop={onDrop}
        className={`dropzone ${dragging ? 'dragging' : ''} relative flex min-h-[220px] items-center justify-center overflow-hidden rounded-[22px] p-4 ${image ? 'cursor-default' : 'cursor-pointer'}`}
      >
        <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(event) => { loadFile(event.target.files?.[0]); event.target.value = ''; }} />
        {image ? (
          <div className="relative flex max-h-[360px] w-full items-center justify-center">
            <img src={image.dataUrl} alt="Pratinjau gambar referensi" className="max-h-[330px] max-w-full rounded-xl object-contain shadow-2xl" />
            <button onClick={(event) => { event.stopPropagation(); onChange(null); }} className="absolute right-2 top-2 rounded-full border border-white/20 bg-black/65 p-2 text-white shadow-lg backdrop-blur-xl transition hover:bg-rose-500/80" title="Hapus gambar" aria-label="Hapus gambar"><X size={16} /></button>
            <div className="absolute bottom-2 left-2 max-w-[80%] truncate rounded-full border border-white/15 bg-black/65 px-3 py-1.5 text-[10px] text-white/75 backdrop-blur-xl">{image.name}</div>
          </div>
        ) : (
          <div className="flex max-w-sm flex-col items-center text-center">
            <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-emerald-300/25 bg-gradient-to-br from-emerald-400/20 to-lime-300/10 text-emerald-200 shadow-[inset_0_1px_1px_rgba(255,255,255,.2),0_0_28px_rgba(16,185,129,.12)]">
              {busy ? <LoaderCircle className="animate-spin" size={24} /> : <Upload size={23} />}
            </div>
            <p className="font-bold text-white/90">{busy ? 'Memproses gambar…' : 'Klik untuk memilih gambar'}</p>
            <p className="mt-1 text-xs leading-5 text-white/40">{description}</p>
            <div className="mt-4 flex flex-wrap justify-center gap-2 text-[10px] font-semibold uppercase tracking-wider text-white/35">
              <span className="rounded-full border border-white/10 px-2.5 py-1">PNG</span><span className="rounded-full border border-white/10 px-2.5 py-1">JPG</span><span className="rounded-full border border-white/10 px-2.5 py-1">WEBP</span><span className="rounded-full border border-white/10 px-2.5 py-1">MAX 20 MB</span>
            </div>
            <p className="mt-4 text-[11px] text-emerald-200/65">Ctrl + V / Cmd + V untuk paste gambar</p>
          </div>
        )}
      </div>
      {!image && <button onClick={() => fileRef.current?.click()} className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-300/80 hover:text-emerald-200"><ImagePlus size={14} /> Pilih file dari perangkat</button>}
    </div>
  );
}

function ApiSettingsModal({ open, onClose, geminiKey, elevenKey, onSave, toast, providerStatus = {}, engineHealth = {} }) {
  const [gemini, setGemini] = useState(geminiKey);
  const [eleven, setEleven] = useState(elevenKey);
  const [showGemini, setShowGemini] = useState(false);
  const [showEleven, setShowEleven] = useState(false);
  const [testGemini, setTestGemini] = useState('idle');
  const [testEleven, setTestEleven] = useState('idle');
  const [busy, setBusy] = useState('');

  useEffect(() => {
    if (open) { setGemini(geminiKey); setEleven(elevenKey); setTestGemini('idle'); setTestEleven('idle'); }
  }, [open, geminiKey, elevenKey]);

  if (!open) return null;

  const test = async (which) => {
    const key = which === 'gemini' ? gemini : eleven;
    setBusy(which);
    if (which === 'gemini') setTestGemini('loading'); else setTestEleven('loading');
    try {
      if (which === 'gemini') await testGeminiKey(key);
      else await testElevenLabsKey(key);
      if (which === 'gemini') setTestGemini('success'); else setTestEleven('success');
      toast(`${which === 'gemini' ? 'Google Gemini' : 'ElevenLabs'} API Key berhasil diuji.`, 'success');
    } catch (error) {
      if (which === 'gemini') setTestGemini('error'); else setTestEleven('error');
      toast(error.message || 'Tes API gagal.', 'error');
    } finally { setBusy(''); }
  };

  const status = (value) => value === 'loading' ? <LoaderCircle size={14} className="animate-spin" /> : value === 'success' ? <Check size={14} className="text-emerald-300" /> : value === 'error' ? <XCircle size={14} className="text-rose-300" /> : null;

  return (
    <div className="modal-backdrop fixed inset-0 z-[80] flex items-center justify-center p-3 sm:p-6" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="glass-panel max-h-[92vh] w-full max-w-[620px] overflow-y-auto rounded-[30px] bg-[#08100d]/90 p-5 sm:p-7">
        <div className="mb-6 flex items-start justify-between gap-4">
          <div><div className="mb-2 flex items-center gap-2 text-[10px] font-extrabold uppercase tracking-[.22em] text-emerald-300"><KeyRound size={13} /> Connection Center</div><h2 className="font-display text-2xl font-bold">API Settings</h2><p className="mt-1 text-sm text-white/45">Simpan dan uji koneksi API milikmu.</p></div>
          <button onClick={onClose} className="rounded-xl border border-white/10 bg-white/5 p-2 text-white/60 hover:bg-white/10 hover:text-white" aria-label="Tutup"><X size={18} /></button>
        </div>

        <div className="space-y-4">
          <div className="rounded-[22px] border border-white/10 bg-black/20 p-4 sm:p-5">
            <div className="mb-3 flex items-center justify-between"><div className="flex items-center gap-2 font-bold"><span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-400/10 text-emerald-300"><Sparkles size={17} /></span> Google Gemini</div><span className="text-[10px] font-semibold uppercase tracking-wider text-white/35">Image Analysis · Text · TTS</span></div>
            <div className="relative"><input type={showGemini ? 'text' : 'password'} value={gemini} onChange={(e) => { setGemini(e.target.value); setTestGemini('idle'); }} placeholder="Masukkan Gemini API Key" className="glass-input w-full rounded-2xl py-3 pl-4 pr-12 text-sm" autoComplete="off" /><button onClick={() => setShowGemini(!showGemini)} className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-white/40 hover:text-white" aria-label="Tampilkan API Key">{showGemini ? <EyeOff size={16} /> : <Eye size={16} />}</button></div>
            <div className="mt-3 flex items-center justify-between gap-3"><p className="text-[11px] text-white/35">Dipakai untuk deskripsi gambar, perencanaan gambar, AI Tools, dan Gemini TTS.</p><button onClick={() => test('gemini')} disabled={!gemini.trim() || busy !== ''} className="glass-button !rounded-xl !px-3 !py-2 !text-xs">{status(testGemini)} Tes koneksi</button></div>
          </div>

          <div className="rounded-[22px] border border-white/10 bg-black/20 p-4 sm:p-5">
            <div className="mb-3 flex items-center justify-between"><div className="flex items-center gap-2 font-bold"><span className="flex h-8 w-8 items-center justify-center rounded-xl bg-lime-400/10 text-lime-300"><AudioLines size={17} /></span> ElevenLabs</div><span className="text-[10px] font-semibold uppercase tracking-wider text-white/35">Voice · MP3</span></div>
            <div className="relative"><input type={showEleven ? 'text' : 'password'} value={eleven} onChange={(e) => { setEleven(e.target.value); setTestEleven('idle'); }} placeholder="Masukkan ElevenLabs API Key" className="glass-input w-full rounded-2xl py-3 pl-4 pr-12 text-sm" autoComplete="off" /><button onClick={() => setShowEleven(!showEleven)} className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-white/40 hover:text-white" aria-label="Tampilkan API Key">{showEleven ? <EyeOff size={16} /> : <Eye size={16} />}</button></div>
            <div className="mt-3 flex items-center justify-between gap-3"><p className="text-[11px] text-white/35">Dipakai khusus untuk mesin TTS ElevenLabs.</p><button onClick={() => test('eleven')} disabled={!eleven.trim() || busy !== ''} className="glass-button !rounded-xl !px-3 !py-2 !text-xs">{status(testEleven)} Tes koneksi</button></div>
          </div>
        </div>

        <div className="mt-4 rounded-[22px] border border-lime-300/15 bg-lime-300/[.045] p-4">
          <div className="mb-3 flex items-center justify-between gap-3">
            <div><p className="text-sm font-bold text-white/85">NexaBot · Nano Banana Pro 2.1</p><p className="mt-1 text-[11px] text-white/40">Image generation · Text-to-image dan image-to-image.</p></div>
            <span className={`rounded-full border px-2.5 py-1 text-[9px] font-bold ${providerStatus.nexabot ? 'border-emerald-300/20 bg-emerald-300/10 text-emerald-200' : 'border-amber-300/20 bg-amber-300/10 text-amber-200'}`}>{providerStatus.nexabot ? 'KEY CONFIGURED' : 'NOT SET'}</span>
          </div>
          <p className="text-[11px] leading-5 text-white/45">API Key dibaca secara aman dari Environment Variables Vercel, bukan disimpan di browser. Pastikan <span className="font-bold text-lime-100">NEXA_API_KEY</span> tersedia pada Production. Biaya mengikuti saldo dan tarif akun NexaBot.</p>
          <a href="https://vercel.com/mujahiid-2/mujabot/settings/environment-variables" target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1.5 text-xs font-bold text-lime-200 hover:text-lime-100">Buka Environment Variables <ArrowRight size={13} /></a>
        </div>

        <div className="mt-4 rounded-[22px] border border-emerald-300/15 bg-emerald-300/[.045] p-4">
          <div className="mb-3 flex items-center justify-between gap-3"><div><p className="text-sm font-bold text-white/85">Image Engine · Replicate</p><p className="mt-1 text-[11px] text-white/40">Satu mesin gambar server-side dengan antrean asinkron. Tidak ada percobaan berantai atau perpindahan provider otomatis.</p></div><span className="rounded-full border border-white/10 bg-black/20 px-2.5 py-1 text-[9px] font-bold text-white/45">SECURE ENV</span></div>
          <div className="flex items-center justify-between rounded-xl border border-white/8 bg-black/20 px-3 py-2.5"><span className="text-xs text-white/70">Replicate API</span><span className={`text-[10px] font-bold ${providerStatus.replicate ? 'text-emerald-200' : 'text-amber-200'}`}>{providerStatus.replicate ? 'KEY CONFIGURED' : 'NOT SET'}</span></div>
          <p className="mt-3 text-[11px] leading-5 text-white/45">FLUX Schnell digunakan untuk teks-ke-gambar. FLUX Kontext Dev digunakan jika kamu mengunggah gambar referensi. Status KEY CONFIGURED hanya memastikan secret tersedia; saldo, billing, dan izin akun tetap harus aktif.</p>
          <a href="https://vercel.com/mujahiid-2/mujabot/settings/environment-variables" target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1.5 text-xs font-bold text-emerald-200 hover:text-emerald-100">Buka Environment Variables <ArrowRight size={13} /></a>
        </div>

        <div className="mt-4 rounded-2xl border border-amber-300/15 bg-amber-300/[.06] p-3.5 text-xs leading-5 text-amber-100/70"><div className="mb-1 flex items-center gap-2 font-bold text-amber-100/90"><ShieldCheck size={14} /> Catatan keamanan</div>Replicate menggunakan secret server-side Vercel sehingga token tidak dikirim ke browser. Gemini dan ElevenLabs masih menggunakan key melalui API Settings seperti versi sebelumnya. Setiap gambar yang berhasil dibuat dapat mengurangi saldo Replicate.</div>

        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end"><button onClick={onClose} className="glass-button">Batal</button><button onClick={() => { onSave(gemini.trim(), eleven.trim()); onClose(); }} className="primary-button"><Check size={16} /> Simpan API Key</button></div>
      </div>
    </div>
  );
}

function ModuleDescription({
  image, setImage, prompt, setPrompt, apiKey, loading, setLoading,
  toast, sendToGenerate, provider, setProvider, providerStatus = {},
}) {
  const [aspect, setAspect] = useState('auto');
  const [generating, setGenerating] = useState(false);
  const [generatedImage, setGeneratedImage] = useState('');
  const [generationError, setGenerationError] = useState('');

  const run = async () => {
    if (!image) return toast('Masukkan gambar referensi terlebih dahulu.', 'error');
    if (!apiKey) return toast('Masukkan Gemini API Key melalui API Settings.', 'error');
    setLoading(true);
    setPrompt('');
    setGeneratedImage('');
    setGenerationError('');
    try {
      setPrompt(await generateDescription(apiKey, image));
      toast('Deskripsi visual berhasil dibuat.');
    } catch (error) {
      toast(error.message || 'Gagal membuat deskripsi.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const generateFromDescription = async () => {
    if (!image) return toast('Masukkan gambar referensi terlebih dahulu.', 'error');
    if (!prompt.trim()) return toast('Ekstrak atau tulis deskripsi visual terlebih dahulu.', 'error');
    setGenerating(true);
    setGeneratedImage('');
    setGenerationError('');
    try {
      const result = await generateImageWithProvider({ provider, prompt, image, aspect });
      setGeneratedImage(result.imageUrl);
      toast(`Gambar berhasil dibuat dengan ${provider === 'nexabot' ? 'Nano Banana Pro 2.1' : 'Replicate'} dalam ${(result.elapsedMs / 1000).toFixed(1)} detik.`);
    } catch (error) {
      setGenerationError(error.message || 'Gagal membuat gambar dari deskripsi.');
      toast(error.message || 'Gagal membuat gambar dari deskripsi.', 'error');
    } finally {
      setGenerating(false);
    }
  };

  const copyPrompt = async () => {
    if (!prompt.trim()) return toast('Belum ada prompt untuk disalin.', 'error');
    try {
      await navigator.clipboard.writeText(prompt);
      toast('Prompt berhasil disalin.');
    } catch {
      toast('Clipboard tidak dapat diakses oleh browser ini.', 'error');
    }
  };

  return (
    <div className="grid gap-5 xl:grid-cols-[.92fr_1.08fr]">
      <GlassCard className="p-4 sm:p-6">
        <SectionHeading eyebrow="01 / Image analysis" title="Masukkan gambar" description="Unggah satu gambar, tarik ke area ini, atau paste langsung dari clipboard." />
        <UniversalImageInput image={image} onChange={(next) => { setImage(next); setGeneratedImage(''); }} title="Gambar yang akan dianalisis" />
        <div className="mt-5 rounded-2xl border border-white/8 bg-white/[.025] p-3.5">
          <div className="flex items-center gap-2 text-xs font-bold text-emerald-100/80"><ShieldCheck size={15} className="text-emerald-300" /> Aturan analisis aktif</div>
          <p className="mt-1.5 text-xs leading-5 text-white/40">Deskripsi fokus pada pakaian, pose, gestur, ekspresi, kamera, pencahayaan, dan latar. Identitas etnis, rambut, serta struktur wajah tidak dijelaskan.</p>
        </div>
        <button onClick={run} disabled={loading || !image} className="primary-button mt-5 w-full">
          {loading ? <LoaderCircle className="animate-spin" size={17} /> : <WandSparkles size={17} />}
          {loading ? 'Menganalisis gambar…' : 'Ekstrak Deskripsi Visual'}
        </button>
      </GlassCard>

      <div className="space-y-5">
        <GlassCard className="flex min-h-[460px] flex-col p-4 sm:p-6">
          <SectionHeading eyebrow="02 / Prompt output" title="Hasil deskripsi" description="Output siap disalin, diedit, atau langsung dipakai untuk membuat gambar baru." />
          <textarea value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="Deskripsi visual dari Gemini akan muncul di sini…" className="glass-input min-h-[250px] flex-1 resize-y rounded-[20px] p-4 text-sm leading-7" />
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1.5 block text-[10px] font-semibold text-white/45">Model gambar</span>
              <select value={provider} onChange={(event) => setProvider(event.target.value)} className="glass-input w-full rounded-xl px-3 py-3 text-xs">
                {IMAGE_PROVIDER_OPTIONS.map((option) => <option key={option.value} value={option.value} className="bg-[#101a15]">{option.label}</option>)}
              </select>
            </label>
            <label className="block">
              <span className="mb-1.5 block text-[10px] font-semibold text-white/45">Rasio gambar</span>
              <select value={aspect} onChange={(event) => setAspect(event.target.value)} className="glass-input w-full rounded-xl px-3 py-3 text-xs">
                {IMAGE_ASPECT_OPTIONS.filter((option) => option.value !== 'match_input').map((option) => <option key={option.value} value={option.value} className="bg-[#101a15]">{option.label}</option>)}
              </select>
            </label>
          </div>
          <div className="mt-3 rounded-2xl border border-white/8 bg-white/[.025] p-3 text-[10px] leading-5 text-white/45">
            <span className="font-bold text-emerald-200">{provider === 'nexabot' ? 'NexaBot · Nano Banana Pro 2.1' : 'Replicate · FLUX'}</span>
            <br />
            {providerStatus[provider] ? 'Secret provider terdeteksi di server.' : `Provider ${provider === 'nexabot' ? 'NexaBot (NEXA_API_KEY)' : 'Replicate (REPLICATE_API_TOKEN)'} belum terdeteksi di server.`}
            {provider === 'nexabot' ? ' Proses Nano Banana berjalan sinkron; tunggu sampai server mengembalikan hasil.' : ' Proses Replicate memakai job asinkron.'}
          </div>
          <div className="mt-4 flex flex-col gap-2 sm:flex-row">
            <button onClick={copyPrompt} disabled={!prompt.trim()} className="glass-button flex-1"><Copy size={16} /> Copy Prompt</button>
            <button onClick={sendToGenerate} disabled={!image || !prompt.trim()} className="glass-button flex-1">Buka di Generate Gambar <ArrowRight size={16} /></button>
          </div>
          <button onClick={generateFromDescription} disabled={generating || !image || !prompt.trim()} className="primary-button mt-3 w-full">
            {generating ? <LoaderCircle size={17} className="animate-spin" /> : <Sparkles size={17} />}
            {generating ? 'Membuat gambar dari deskripsi…' : `Generate dengan ${provider === 'nexabot' ? 'Nano Banana Pro 2.1' : 'Replicate'}`}
          </button>
          {generationError && <div className="mt-3 rounded-2xl border border-amber-300/20 bg-amber-300/[.05] p-3 text-[10px] leading-5 text-amber-100/75">{generationError}</div>}
        </GlassCard>

        <GlassCard className="p-4 sm:p-6">
          <div className="mb-3 flex items-center justify-between gap-3">
            <div><h3 className="font-display text-lg font-bold">Hasil gambar</h3><p className="mt-1 text-xs text-white/40">Hasil generasi dari prompt di atas.</p></div>
            {generatedImage && <span className="rounded-full border border-emerald-300/20 bg-emerald-300/10 px-3 py-1.5 text-[10px] font-bold text-emerald-200">READY</span>}
          </div>
          <div className="preview-frame flex min-h-[300px] items-center justify-center overflow-hidden rounded-[20px] p-3">
            {generating ? <div className="flex flex-col items-center text-center"><LoaderCircle size={28} className="animate-spin text-emerald-200" /><p className="mt-3 text-sm font-bold text-white/70">Sedang membuat gambar…</p><p className="mt-1 text-xs text-white/35">{provider === 'nexabot' ? 'NexaBot · Nano Banana Pro 2.1' : 'Replicate · FLUX'}</p></div>
              : generatedImage ? <img src={generatedImage} alt="Hasil generate dari deskripsi" className="max-h-[560px] max-w-full rounded-xl object-contain" />
                : <p className="text-center text-xs text-white/35">Belum ada gambar yang dihasilkan.</p>}
          </div>
          <button onClick={() => generatedImage && downloadImageOutput(generatedImage, 'mujabot-description-generated.png').catch((error) => toast(error.message || 'Gagal mengunduh gambar.', 'error'))} disabled={!generatedImage} className="glass-button mt-3 w-full"><Download size={15} /> Download PNG</button>
        </GlassCard>
      </div>
    </div>
  );
}

const AI_TOOL_OPTIONS = [
  { value: 'caption', label: 'Generate Caption & Hashtag', description: 'Caption media sosial, hook, dan hashtag.' },
  { value: 'article', label: 'Generate Artikel', description: 'Artikel informatif dengan struktur yang jelas.' },
  { value: 'product', label: 'Generate Deskripsi Produk', description: 'Copywriting produk untuk toko online.' },
  { value: 'script', label: 'Generate Naskah Video', description: 'Naskah video pendek dengan hook dan CTA.' },
  { value: 'ideas', label: 'Generate Ide Konten', description: 'Ide konten dan kalender publikasi.' },
  { value: 'prompt', label: 'Generate Prompt AI', description: 'Prompt terstruktur untuk gambar atau video AI.' },
];

function ModuleAITools({ apiKey, toast }) {
  const [tool, setTool] = useState('caption');
  const [brief, setBrief] = useState('');
  const [tone, setTone] = useState('Natural, jelas, dan menarik');
  const [output, setOutput] = useState('');
  const [loading, setLoading] = useState(false);

  const run = async () => {
    if (!apiKey) return toast('Masukkan Gemini API Key melalui API Settings terlebih dahulu.', 'error');
    if (!brief.trim()) return toast('Masukkan topik atau bahan yang ingin dibuat.', 'error');
    const selected = AI_TOOL_OPTIONS.find((item) => item.value === tool);
    const instructions = {
      caption: `Buat caption media sosial berbahasa Indonesia berdasarkan bahan berikut: ${brief.trim()}. Gaya bahasa: ${tone}. Berikan 3 alternatif caption, satu hook pembuka, dan 5–10 hashtag relevan. Jangan membuat klaim fakta yang tidak diberikan.`,
      article: `Tulis artikel berbahasa Indonesia berdasarkan topik/bahan berikut: ${brief.trim()}. Gaya bahasa: ${tone}. Susun judul, pembuka, subjudul yang runtut, isi yang informatif, dan penutup. Jangan mengarang data, kutipan, atau sumber.`,
      product: `Buat deskripsi produk berbahasa Indonesia dari informasi berikut: ${brief.trim()}. Gaya bahasa: ${tone}. Hasil harus mencakup judul produk, manfaat utama, fitur yang benar-benar disebutkan, deskripsi singkat, dan ajakan membeli. Jangan menambahkan spesifikasi yang tidak diberikan.`,
      script: `Buat naskah video berbahasa Indonesia dari brief berikut: ${brief.trim()}. Gaya bahasa: ${tone}. Susun hook 3 detik pertama, narasi/adegan utama, teks layar, dan CTA. Buat durasi sekitar 30–45 detik kecuali brief meminta durasi lain.`,
      ideas: `Buat ide konten berdasarkan tema berikut: ${brief.trim()}. Gaya bahasa: ${tone}. Berikan 10 ide yang berbeda, masing-masing berisi judul, konsep singkat, format konten, dan hook pembuka. Hindari ide yang terlalu mirip.`,
      prompt: `Ubah brief berikut menjadi prompt AI yang rinci dan siap digunakan: ${brief.trim()}. Gaya bahasa: ${tone}. Buat prompt visual yang menyebut subjek, komposisi, sudut kamera, pencahayaan, warna, latar, suasana, detail, dan rasio yang disarankan. Jangan menambahkan tulisan/logo kecuali diminta.`,
    };
    setLoading(true);
    setOutput('');
    try {
      const text = await generateText(apiKey, `${instructions[tool]}\n\nBerikan hasil akhir yang siap digunakan. Jangan menjelaskan proses berpikir atau menyebut bahwa kamu adalah AI.`);
      setOutput(text);
      toast(`${selected?.label || 'Konten AI'} berhasil dibuat.`);
    } catch (error) {
      toast(error.message || 'Gagal membuat konten AI.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const copyOutput = async () => {
    if (!output) return;
    try {
      await navigator.clipboard.writeText(output);
      toast('Hasil berhasil disalin.');
    } catch {
      toast('Clipboard tidak dapat diakses oleh browser ini.', 'error');
    }
  };

  return (
    <div className="grid gap-5 xl:grid-cols-[.88fr_1.12fr]">
      <GlassCard className="p-4 sm:p-6">
        <SectionHeading eyebrow="01 / AI workspace" title="Pilih alat AI" description="Satu ruang untuk membuat teks, ide, naskah, dan prompt kreatif." />
        <div className="grid gap-2">
          {AI_TOOL_OPTIONS.map((item) => <button key={item.value} onClick={() => setTool(item.value)} className={`rounded-2xl border p-3 text-left transition ${tool === item.value ? 'border-emerald-300/35 bg-emerald-300/10' : 'border-white/10 bg-black/15 hover:bg-white/[.04]'}`}><span className={`block text-xs font-bold ${tool === item.value ? 'text-emerald-100' : 'text-white/75'}`}>{item.label}</span><span className="mt-1 block text-[10px] leading-4 text-white/40">{item.description}</span></button>)}
        </div>
        <label className="mt-5 block"><span className="mb-2 block text-xs font-bold text-white/75">Topik / brief / bahan</span><textarea value={brief} onChange={(event) => setBrief(event.target.value)} placeholder="Tuliskan topik, informasi produk, target audiens, atau ide awal…" className="glass-input min-h-[170px] w-full resize-y rounded-2xl p-4 text-sm leading-6" /></label>
        <label className="mt-4 block"><span className="mb-2 block text-xs font-bold text-white/75">Gaya bahasa</span><input value={tone} onChange={(event) => setTone(event.target.value)} className="glass-input w-full rounded-xl px-3 py-3 text-xs" placeholder="Contoh: profesional, santai, persuasif" /></label>
        <button onClick={run} disabled={loading || !brief.trim()} className="primary-button mt-5 w-full">{loading ? <LoaderCircle size={17} className="animate-spin" /> : <WandSparkles size={17} />} {loading ? 'Sedang membuat…' : 'Generate AI'}</button>
      </GlassCard>

      <GlassCard className="flex min-h-[600px] flex-col p-4 sm:p-6">
        <div className="mb-4 flex items-start justify-between gap-3"><div><div className="mb-2 flex items-center gap-2 text-[10px] font-extrabold uppercase tracking-[.22em] text-emerald-300/75"><span className="h-1.5 w-1.5 rounded-full bg-lime-300" /> 02 / AI output</div><h2 className="font-display text-2xl font-bold">Hasil generate</h2><p className="mt-1 text-sm text-white/45">Output bisa diedit, disalin, dan digunakan kembali.</p></div>{output && <span className="rounded-full border border-emerald-300/20 bg-emerald-300/10 px-3 py-1.5 text-[10px] font-bold text-emerald-200">READY</span>}</div>
        <textarea value={output} onChange={(event) => setOutput(event.target.value)} placeholder="Hasil generate AI akan muncul di sini…" className="glass-input min-h-[430px] flex-1 resize-y rounded-[20px] p-4 text-sm leading-7" />
        <button onClick={copyOutput} disabled={!output} className="glass-button mt-4 w-full"><Copy size={16} /> Salin Hasil</button>
      </GlassCard>
    </div>
  );
}

function ModuleGenerate({ image, setImage, prompt, setPrompt, toast, providerStatus = {}, provider, setProvider }) {
  const [loading, setLoading] = useState(false);
  const [output, setOutput] = useState('');
  const [lastError, setLastError] = useState('');
  const [lightbox, setLightbox] = useState(false);
  const [aspect, setAspect] = useState('auto');

  useEffect(() => {
    const onKey = (event) => { if (event.key === 'Escape') setLightbox(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const run = async () => {
    if (!prompt.trim()) return toast('Tuliskan prompt gambar terlebih dahulu.', 'error');
    setLoading(true);
    setOutput('');
    setLastError('');
    try {
      const result = await generateImageWithProvider({ provider, prompt, image, aspect });
      setOutput(result.imageUrl);
      toast(`Gambar berhasil dibuat dengan ${provider === 'nexabot' ? 'Nano Banana Pro 2.1' : 'Replicate'} dalam ${(result.elapsedMs / 1000).toFixed(1)} detik.`);
    } catch (error) {
      const message = error.message || 'Gagal membuat gambar.';
      setLastError(message);
      toast(message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const providerConfigured = Boolean(providerStatus[provider]);
  const providerName = provider === 'nexabot' ? 'NexaBot · Nano Banana Pro 2.1' : 'Replicate · FLUX';

  return (
    <div className="grid gap-5 xl:grid-cols-[.88fr_1.12fr]">
      <div className="space-y-5">
        <GlassCard className="p-4 sm:p-6">
          <SectionHeading eyebrow="01 / Reference" title="Gambar referensi" description="Opsional. Jika gambar diunggah, model akan mengolah gambar referensi bersama prompt." />
          <UniversalImageInput image={image} onChange={(next) => { setImage(next); setOutput(''); }} title="Reference image" />
        </GlassCard>
        <GlassCard className="p-4 sm:p-6">
          <SectionHeading eyebrow="02 / Prompt" title="Instruksi gambar" description="Tulis hasil visual yang ingin kamu buat." />
          <textarea value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="Contoh: Buat potret editorial sinematik dengan pencahayaan studio lembut…" className="glass-input min-h-[170px] w-full resize-y rounded-[20px] p-4 text-sm leading-7" />
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1.5 block text-[10px] font-semibold text-white/45">Model AI gambar</span>
              <select value={provider} onChange={(event) => setProvider(event.target.value)} className="glass-input w-full rounded-xl px-3 py-3 text-xs">
                {IMAGE_PROVIDER_OPTIONS.map((option) => <option key={option.value} value={option.value} className="bg-[#101a15]">{option.label}</option>)}
              </select>
            </label>
            <label className="block">
              <span className="mb-1.5 block text-[10px] font-semibold text-white/45">Rasio gambar</span>
              <select value={aspect} onChange={(event) => setAspect(event.target.value)} className="glass-input w-full rounded-xl px-3 py-3 text-xs">
                {IMAGE_ASPECT_OPTIONS.filter((option) => image || option.value !== 'match_input').map((option) => <option key={option.value} value={option.value} className="bg-[#101a15]">{option.label}</option>)}
              </select>
            </label>
          </div>
          <div className="mt-3 rounded-2xl border border-white/8 bg-white/[.025] p-3.5 text-[10px] leading-5 text-white/45">
            <span className="font-bold text-emerald-200">{providerName}</span><br />
            {providerConfigured ? 'Secret provider terdeteksi di server.' : `Secret ${provider === 'nexabot' ? 'NEXA_API_KEY' : 'REPLICATE_API_TOKEN'} belum terdeteksi di server.`}
            {provider === 'nexabot'
              ? ' Nano Banana memakai endpoint sinkron; biasanya 30–60 detik. MUJABOT tidak mengirim ulang otomatis jika terjadi timeout.'
              : ' FLUX memakai antrean asinkron; MUJABOT memeriksa job yang sama sampai selesai.'}
          </div>
          <button onClick={run} disabled={loading || !prompt.trim()} className="primary-button mt-5 w-full">
            {loading ? <LoaderCircle size={17} className="animate-spin" /> : <Sparkles size={17} />}
            {loading ? 'Menghasilkan gambar…' : 'Generate Gambar'}
          </button>
          {lastError && <div className="mt-3 rounded-2xl border border-amber-300/20 bg-amber-300/[.05] p-3"><p className="text-xs font-bold text-amber-100">Gambar belum berhasil dibuat.</p><p className="mt-1 whitespace-pre-line text-[10px] leading-4 text-white/50">{lastError}</p><p className="mt-2 text-[10px] leading-4 text-white/40">Tidak ada pengiriman ulang otomatis setelah timeout atau error yang berpotensi ditagih. Periksa saldo, token, dan status provider sebelum mencoba kembali.</p></div>}
        </GlassCard>
      </div>

      <GlassCard className="flex min-h-[600px] flex-col p-4 sm:p-6">
        <div className="mb-4 flex items-start justify-between gap-3"><div><div className="mb-2 flex items-center gap-2 text-[10px] font-extrabold uppercase tracking-[.22em] text-emerald-300/75"><span className="h-1.5 w-1.5 rounded-full bg-lime-300" /> 03 / Render preview</div><h2 className="font-display text-2xl font-bold">Canvas hasil</h2><p className="mt-1 text-sm text-white/45">Pratinjau gambar yang dihasilkan AI.</p></div>{output && <span className="rounded-full border border-emerald-300/20 bg-emerald-300/10 px-3 py-1.5 text-[10px] font-bold text-emerald-200">READY</span>}</div>
        <div className="preview-frame relative flex min-h-[430px] flex-1 items-center justify-center rounded-[22px] p-3">
          {loading ? <div className="relative flex h-full min-h-[390px] w-full flex-col items-center justify-center overflow-hidden rounded-[17px]"><div className="shimmer absolute inset-0" /><div className="scan-line" /><div className="relative z-10 flex h-16 w-16 items-center justify-center rounded-2xl border border-emerald-300/25 bg-emerald-300/10 text-emerald-200 shadow-glow"><WandSparkles size={28} className="animate-pulse" /></div><p className="relative z-10 mt-5 text-sm font-bold text-white/80">Sedang merender visual…</p><p className="relative z-10 mt-1 text-xs text-white/35">{providerName}</p></div>
            : output ? <button onClick={() => setLightbox(true)} className="group relative flex h-full w-full items-center justify-center"><img src={output} alt="Hasil generate" className="max-h-[560px] max-w-full rounded-xl object-contain" /><span className="absolute bottom-3 right-3 rounded-full border border-white/20 bg-black/65 px-3 py-2 text-[11px] font-semibold text-white/80 opacity-0 backdrop-blur-xl transition group-hover:opacity-100"><Eye size={13} className="mr-1 inline" /> Perbesar</span></button>
              : <div className="flex max-w-xs flex-col items-center text-center"><div className="mb-4 flex h-16 w-16 items-center justify-center rounded-[22px] border border-white/10 bg-white/[.04] text-white/25"><FileImage size={28} /></div><p className="font-bold text-white/55">Belum ada hasil gambar</p><p className="mt-1 text-xs leading-5 text-white/30">Gambar yang berhasil dibuat akan tampil di area ini.</p></div>}
        </div>
        <div className="mt-4 flex flex-col gap-2 sm:flex-row"><button onClick={() => output && downloadImageOutput(output, 'mujabot-generated.png').catch((error) => toast(error.message || 'Gagal mengunduh gambar.', 'error'))} disabled={!output} className="glass-button flex-1"><Download size={16} /> Download PNG</button><button onClick={() => output && setLightbox(true)} disabled={!output} className="glass-button flex-1"><Eye size={16} /> Full Screen</button></div>
      </GlassCard>

      {lightbox && output && <div className="modal-backdrop fixed inset-0 z-[90] flex items-center justify-center p-3 sm:p-8" onMouseDown={(event) => { if (event.target === event.currentTarget) setLightbox(false); }}><div className="relative flex h-full max-h-[94vh] w-full max-w-6xl items-center justify-center rounded-[28px] border border-white/15 bg-neutral-950/55 p-3 shadow-2xl backdrop-blur-3xl sm:p-6"><button onClick={() => setLightbox(false)} className="absolute right-4 top-4 z-10 rounded-full border border-white/20 bg-black/55 p-2 text-white/80 hover:bg-white/15" aria-label="Tutup lightbox"><X size={18} /></button><img src={output} alt="Hasil gambar layar penuh" className="max-h-full max-w-full rounded-xl object-contain" /><button onClick={() => downloadImageOutput(output, 'mujabot-generated.png').catch((error) => toast(error.message || 'Gagal mengunduh gambar.', 'error'))} className="absolute bottom-4 right-4 glass-button !bg-black/55"><Download size={15} /> Download</button></div></div>}
    </div>
  );
}

function buildSafePoseRenderPrompt(pose, scene = '') {
  const cleanScene = String(scene || '').trim();
  const cleanAngle = String(pose?.angle || 'Eye-Level').trim();
  const cleanTitle = String(pose?.title || 'Professional portrait').trim();
  const cleanDetail = String(pose?.prompt || '').trim();
  return [
    'Create a clean, professional portrait using the provided reference image.',
    'Preserve the same adult subject, identity, clothing, accessories, and overall visual style.',
    'Keep the clothing modest, fully clothed, and non-transparent.',
    `Use this camera angle or framing: ${cleanAngle}.`,
    `Variation goal: ${cleanTitle}.`,
    cleanScene ? `Additional scene direction: ${cleanScene}.` : 'Keep the background and lighting naturally consistent with the reference image.',
    cleanDetail ? `Extra pose direction: ${cleanDetail}.` : '',
    'Keep the pose natural, neutral, safe, and appropriate for editorial or catalog photography.',
    'Do not create sensual, provocative, or suggestive posing. Keep the result respectful and realistic.',
  ].filter(Boolean).join(' ');
}

function ModulePose({ image, setImage, apiKey, toast, provider, setProvider, providerStatus = {} }) {
  const [count, setCount] = useState(2);
  const [scene, setScene] = useState('');
  const [aspect, setAspect] = useState('match_input');
  const [planning, setPlanning] = useState(false);
  const [poses, setPoses] = useState([]);
  const [lightboxIndex, setLightboxIndex] = useState(-1);
  const [batchRunning, setBatchRunning] = useState(false);

  const generated = poses.filter((pose) => pose.status === 'done' && pose.image).length;
  const isBusy = planning || batchRunning || poses.some((pose) => pose.status === 'generating');

  useEffect(() => {
    const onKey = (event) => {
      if (lightboxIndex < 0) return;
      if (event.key === 'Escape') setLightboxIndex(-1);
      if (event.key === 'ArrowRight') setLightboxIndex((value) => (value + 1) % poses.length);
      if (event.key === 'ArrowLeft') setLightboxIndex((value) => (value - 1 + poses.length) % poses.length);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxIndex, poses.length]);

  const updatePose = (id, patch) => setPoses((current) => current.map((pose) => pose.id === id ? { ...pose, ...patch } : pose));

  const generatePose = async (pose, refImage = image) => {
    updatePose(pose.id, { status: 'generating', error: '' });
    try {
      const result = await generateImageWithProvider({
        provider,
        prompt: buildSafePoseRenderPrompt(pose, scene),
        image: refImage,
        aspect,
      });
      updatePose(pose.id, { status: 'done', image: result.imageUrl, error: '' });
      return { success: true, elapsedMs: result.elapsedMs };
    } catch (error) {
      updatePose(pose.id, { status: 'error', error: error.message || 'Gagal menghasilkan gambar.' });
      const stopBatch = [401, 402, 403, 429, 500, 502, 503, 504].includes(Number(error.status))
        || /saldo|billing|token replicate|api key|kuota|tidak mencukupi|job id|timeout|melewati batas/i.test(error.message || '');
      return { success: false, stopBatch, error: error.message || 'Gagal menghasilkan gambar.' };
    }
  };

  const startStudio = async () => {
    if (!image) return toast('Masukkan gambar referensi terlebih dahulu.', 'error');
    if (!apiKey) return toast('Gemini API Key tetap diperlukan untuk merencanakan variasi pose. Isi melalui API Settings.', 'error');
    setPlanning(true); setBatchRunning(false); setPoses([]);
    try {
      const planned = await planPoses(apiKey, image, count, scene);
      const next = planned.map((pose, index) => ({ ...pose, id: makeId(), index, status: 'queued', image: '', error: '' }));
      setPoses(next); setPlanning(false); setBatchRunning(true);
      // Each pose is one distinct user-requested image. Stop the batch when
      // the provider reports a shared account/token/billing problem.
      let successCount = 0;
      let stoppedByProvider = false;
      for (let index = 0; index < next.length; index += 1) {
        const result = await generatePose(next[index], image);
        if (result.success) successCount += 1;
        if (!result.success && result.stopBatch) {
          stoppedByProvider = true;
          const reason = result.error || 'Provider tidak dapat menerima permintaan.';
          for (const remaining of next.slice(index + 1)) {
            updatePose(remaining.id, { status: 'error', error: `Batch dihentikan agar tidak mengirim permintaan berulang. Penyebab: ${reason}` });
          }
          break;
        }
      }
      if (successCount === 0) {
        toast('Gambar tidak berhasil dibuat. Periksa detail error pada kartu.', 'error');
      } else if (successCount < next.length) {
        toast(`${successCount} dari ${next.length} gambar berhasil dibuat${stoppedByProvider ? '. Batch dihentikan untuk mencegah percobaan berulang.' : '.'}`, 'error');
      } else {
        toast(`Semua ${successCount} gambar berhasil dibuat.`);
      }
    } catch (error) {
      toast(error.message || 'Gagal merencanakan pose.', 'error');
    } finally { setPlanning(false); setBatchRunning(false); }
  };

  const regenerate = async (pose) => {
    if (!apiKey) return toast('Gemini API Key tetap diperlukan untuk perencanaan pose.', 'error');
    if (pose.status === 'generating') return;
    const result = await generatePose(pose, image);
    if (result.success) {
      toast(`Gambar berhasil dibuat dalam ${(result.elapsedMs / 1000).toFixed(1)} detik.`);
    } else {
      toast('Regenerasi gambar gagal. Periksa pesan pada kartu.', 'error');
    }
  };

  const downloadZip = async () => {
    const items = poses.filter((pose) => pose.image);
    if (!items.length) return toast('Belum ada gambar pose yang bisa diunduh.', 'error');
    try {
      const zip = new JSZip();
      await Promise.all(items.map(async (pose, index) => {
        const original = await imageOutputToBlob(pose.image);
        const blob = await imageBlobToPng(original);
        zip.file(`mujabot-pose-${String(index + 1).padStart(2, '0')}-${pose.angle.toLowerCase().replaceAll(' ', '-')}.png`, blob);
      }));
      const blob = await zip.generateAsync({ type: 'blob' });
      downloadBlob(blob, 'mujabot-studio-pose.zip');
      toast(`${items.length} gambar pose dimasukkan ke ZIP.`);
    } catch (error) { toast(error.message || 'Gagal membuat ZIP.', 'error'); }
  };

  return (
    <div className="space-y-5">
      <div className="grid gap-5 xl:grid-cols-[.82fr_1.18fr]">
        <GlassCard className="p-4 sm:p-6">
          <SectionHeading eyebrow="01 / Pose setup" title="Generate Gambar dan Deskripsi" description="Buat beberapa variasi visual dari satu foto referensi, lengkap dengan deskripsi prompt setiap hasil." />
          <UniversalImageInput image={image} onChange={setImage} title="Subjek referensi" />
          <div className="mt-5 rounded-[22px] border border-white/10 bg-black/20 p-4">
            <div className="mb-3 flex items-center justify-between"><label className="text-sm font-bold text-white/85">Jumlah gambar</label><span className="flex h-9 min-w-10 items-center justify-center rounded-xl border border-lime-300/25 bg-lime-300/10 px-3 font-display text-lg font-bold text-lime-200 shadow-[0_0_20px_rgba(132,204,22,.12)]">{count}</span></div>
            <input type="range" min="1" max="4" step="1" value={count} onChange={(e) => setCount(Number(e.target.value))} className="range-slider w-full cursor-pointer" />
            <div className="mt-1 flex justify-between text-[10px] text-white/35"><span>1 gambar</span><span>4 gambar</span></div>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className="block"><span className="mb-2 block text-sm font-bold text-white/85">Rasio pose</span><select value={aspect} onChange={(e) => setAspect(e.target.value)} className="glass-input w-full rounded-2xl px-3.5 py-3 text-sm">{IMAGE_ASPECT_OPTIONS.map((option) => <option key={option.value} value={option.value} className="bg-[#101a15]">{option.label}</option>)}</select></label>
            <label className="block"><span className="mb-2 block text-sm font-bold text-white/85">Model AI gambar</span><select value={provider} onChange={(event) => setProvider(event.target.value)} className="glass-input w-full rounded-2xl px-3.5 py-3 text-sm">{IMAGE_PROVIDER_OPTIONS.map((option) => <option key={option.value} value={option.value} className="bg-[#101a15]">{option.label}</option>)}</select></label>
          </div>
          <div className="mt-3 rounded-2xl border border-white/10 bg-black/20 p-3.5 text-[10px] leading-5 text-white/45">{providerStatus[provider] ? 'Secret provider terdeteksi di server.' : `Secret ${provider === 'nexabot' ? 'NEXA_API_KEY' : 'REPLICATE_API_TOKEN'} belum terdeteksi di server.`} {provider === 'nexabot' ? 'Nano Banana berjalan sinkron; batch diproses satu per satu untuk menjaga antrean dan kredit.' : 'Replicate berjalan dengan job asinkron.'}</div>
          <div className="mt-4"><label className="mb-2 block text-sm font-bold text-white/85">Instruksi scene / style <span className="font-normal text-white/35">(opsional)</span></label><textarea value={scene} onChange={(e) => setScene(e.target.value)} placeholder="Contoh: editorial fashion di studio minimalis, pencahayaan softbox…" className="glass-input min-h-[105px] w-full resize-y rounded-2xl p-3.5 text-sm leading-6" /></div>
          <button onClick={startStudio} disabled={isBusy || !image} className="primary-button mt-5 w-full">{isBusy ? <LoaderCircle size={17} className="animate-spin" /> : <Layers size={17} />} {planning ? 'Menyusun deskripsi…' : batchRunning ? 'Menghasilkan gambar…' : 'Generate Gambar dan Deskripsi'}</button>
          <p className="mt-3 text-center text-[10px] leading-4 text-white/35">Gemini menyusun prompt; model terpilih membuat gambar. Batch berjalan satu per satu dan tidak berpindah provider otomatis.</p>
        </GlassCard>

        <GlassCard className="p-4 sm:p-6">
          <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"><div><div className="mb-2 flex items-center gap-2 text-[10px] font-extrabold uppercase tracking-[.22em] text-emerald-300/75"><span className="h-1.5 w-1.5 rounded-full bg-lime-300" /> 02 / Generation status</div><h2 className="font-display text-2xl font-bold">Galeri gambar & deskripsi</h2><p className="mt-1 text-sm text-white/45">Setiap kartu dapat dibuat ulang secara terpisah.</p></div><div className="flex items-center gap-2"><span className="rounded-full border border-white/10 bg-black/20 px-3 py-2 text-xs text-white/60"><span className="font-bold text-emerald-200">{generated}</span> / {poses.length || count} selesai</span><button onClick={downloadZip} disabled={!generated} className="glass-button !rounded-xl !px-3 !py-2 !text-xs"><Download size={14} /> Semua ZIP</button></div></div>
          {poses.length === 0 ? <div className="flex min-h-[360px] flex-col items-center justify-center rounded-[22px] border border-dashed border-white/10 bg-black/15 px-6 text-center"><div className="mb-4 flex h-16 w-16 items-center justify-center rounded-[22px] border border-white/10 bg-white/[.04] text-white/25"><Layers size={28} /></div><p className="font-bold text-white/55">Galeri masih kosong</p><p className="mt-1 max-w-xs text-xs leading-5 text-white/30">Setelah proses dimulai, rencana dan hasil setiap pose akan tampil di sini.</p></div> : <div className="grid gap-3 sm:grid-cols-2">
            {poses.map((pose, index) => <div key={pose.id} className="group overflow-hidden rounded-[21px] border border-white/10 bg-black/20 transition hover:border-emerald-300/25 hover:bg-white/[.035]">
              <div className="relative flex aspect-[4/4.4] items-center justify-center overflow-hidden bg-black/25">
                {pose.image ? <button onClick={() => setLightboxIndex(index)} className="h-full w-full"><img src={pose.image} alt={pose.title} className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.025]" /></button> : pose.status === 'generating' || pose.status === 'queued' ? <div className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden"><div className="shimmer absolute inset-0" />{pose.status === 'generating' ? <LoaderCircle size={25} className="relative z-10 animate-spin text-emerald-200" /> : <Sparkles size={25} className="relative z-10 text-white/30" />}<span className="relative z-10 mt-3 text-[11px] font-semibold text-white/55">{pose.status === 'generating' ? 'Generating…' : 'Dalam antrean…'}</span></div> : <div className="flex h-full flex-col items-center justify-center px-4 text-center"><XCircle size={24} className="text-rose-300/70" /><span className="mt-2 text-[11px] font-semibold text-rose-100/70">Gagal dibuat</span><span className="mt-1 max-h-28 overflow-y-auto whitespace-pre-line break-words text-[10px] leading-4 text-white/35">{pose.error}</span>{pose.status === 'error' && <span className="mt-3 max-w-xs text-[10px] leading-4 text-amber-200/75">Tidak ada pengiriman ulang otomatis. Gunakan tombol regenerasi hanya setelah memeriksa penyebab error.</span>}</div>}
                <div className="absolute left-3 top-3 rounded-full border border-white/15 bg-black/65 px-2.5 py-1 text-[10px] font-bold text-white/85 backdrop-blur-xl">POSE {String(index + 1).padStart(2, '0')}</div>
                <button onClick={() => regenerate(pose)} disabled={pose.status === 'generating' || !image} className="absolute right-3 top-3 rounded-xl border border-white/20 bg-black/65 p-2 text-white/75 opacity-100 backdrop-blur-xl transition hover:border-emerald-300/40 hover:text-emerald-200 disabled:opacity-40 sm:opacity-0 sm:group-hover:opacity-100" title="Regenerate pose"><RefreshCw size={14} className={pose.status === 'generating' ? 'animate-spin' : ''} /></button>
              </div>
              <div className="p-3.5"><div className="flex items-start justify-between gap-2"><div><h3 className="text-xs font-bold text-white/90">{pose.title}</h3><p className="mt-1 text-[10px] font-semibold uppercase tracking-wider text-emerald-200/65">{pose.angle}</p></div><span className={`rounded-full px-2 py-1 text-[9px] font-bold uppercase tracking-wider ${pose.status === 'done' ? 'bg-emerald-300/10 text-emerald-200' : pose.status === 'error' ? 'bg-rose-300/10 text-rose-200' : 'bg-white/5 text-white/40'}`}>{pose.status}</span></div><p className="mt-2 line-clamp-3 text-[10px] leading-4 text-white/40">{pose.prompt}</p>
                <div className="mt-3 flex gap-2"><button onClick={() => pose.image && downloadImageOutput(pose.image, `mujabot-pose-${index + 1}.png`).catch((error) => toast(error.message || 'Gagal mengunduh pose.', 'error'))} disabled={!pose.image} className="glass-button flex-1 !rounded-xl !px-2 !py-2 !text-[10px]"><Download size={13} /> PNG</button><button onClick={() => setLightboxIndex(index)} disabled={!pose.image} className="glass-button flex-1 !rounded-xl !px-2 !py-2 !text-[10px]"><Eye size={13} /> Preview</button></div></div>
            </div>)}
          </div>}
        </GlassCard>
      </div>

      {lightboxIndex >= 0 && poses[lightboxIndex]?.image && <div className="modal-backdrop fixed inset-0 z-[90] flex items-center justify-center p-3 sm:p-7" onMouseDown={(event) => { if (event.target === event.currentTarget) setLightboxIndex(-1); }}><div className="glass-panel relative flex h-full max-h-[94vh] w-full max-w-6xl flex-col items-center justify-center rounded-[28px] bg-neutral-950/60 p-3 sm:p-6"><button onClick={() => setLightboxIndex(-1)} className="absolute right-4 top-4 z-20 rounded-full border border-white/20 bg-black/55 p-2 text-white/80 hover:bg-white/15"><X size={18} /></button><button onClick={() => setLightboxIndex((lightboxIndex - 1 + poses.length) % poses.length)} className="absolute left-3 top-1/2 z-20 -translate-y-1/2 rounded-full border border-white/20 bg-black/60 p-3 text-white/80 hover:bg-emerald-500/25 sm:left-5"><ArrowLeft size={19} /></button><img src={poses[lightboxIndex].image} alt={poses[lightboxIndex].title} className="max-h-[calc(100%-70px)] max-w-full rounded-xl object-contain" /><button onClick={() => setLightboxIndex((lightboxIndex + 1) % poses.length)} className="absolute right-3 top-1/2 z-20 -translate-y-1/2 rounded-full border border-white/20 bg-black/60 p-3 text-white/80 hover:bg-emerald-500/25 sm:right-5"><ArrowRight size={19} /></button><div className="mt-4 flex items-center gap-3"><span className="text-xs font-bold text-white">{poses[lightboxIndex].title}</span><span className="text-[10px] uppercase tracking-wider text-emerald-200/70">{poses[lightboxIndex].angle}</span><button onClick={() => downloadImageOutput(poses[lightboxIndex].image, `mujabot-pose-${lightboxIndex + 1}.png`).catch((error) => toast(error.message || 'Gagal mengunduh pose.', 'error'))} className="glass-button !rounded-xl !px-3 !py-2 !text-xs"><Download size={14} /> Download</button></div><p className="mt-2 text-[10px] text-white/30">Gunakan tombol panah kiri/kanan untuk berpindah · Esc untuk menutup</p></div></div>}
    </div>
  );
}



function VideoWatermarkTool({ src, onClose, toast }) {
  const videoRef = useRef(null);
  const stageRef = useRef(null);
  const dragStartRef = useRef(null);
  const animationRef = useRef(0);
  const [dimensions, setDimensions] = useState({ width: 16, height: 9 });
  const [selecting, setSelecting] = useState(false);
  const [selection, setSelection] = useState(null);
  const [mode, setMode] = useState('crop');
  const [blurStrength, setBlurStrength] = useState(18);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const [outputFormat, setOutputFormat] = useState('');

  const pointFromEvent = (event) => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect?.width || !rect?.height) return null;
    return {
      x: Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height)),
    };
  };

  const onPointerDown = (event) => {
    if (!selecting || processing) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    const point = pointFromEvent(event);
    if (!point) return;
    dragStartRef.current = point;
    setSelection({ x: point.x, y: point.y, w: 0, h: 0 });
  };

  const onPointerMove = (event) => {
    if (!dragStartRef.current) return;
    const point = pointFromEvent(event);
    if (!point) return;
    const start = dragStartRef.current;
    setSelection({
      x: Math.min(start.x, point.x),
      y: Math.min(start.y, point.y),
      w: Math.abs(point.x - start.x),
      h: Math.abs(point.y - start.y),
    });
  };

  const onPointerUp = () => {
    dragStartRef.current = null;
    setSelecting(false);
  };

  const processVideo = async () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return setError('Video belum siap. Tunggu sampai preview selesai dimuat.');
    if (!selection || selection.w < 0.008 || selection.h < 0.008) {
      return setError(mode === 'crop'
        ? 'Pilih area video yang ingin dipertahankan dengan menarik kotak pada video.'
        : 'Tandai area watermark terlebih dahulu dengan menarik kotak pada video.');
    }
    if (mode === 'crop' && (selection.w < 0.18 || selection.h < 0.18)) {
      return setError('Area crop terlalu kecil. Pilih bagian video yang lebih luas agar hasil tetap layak ditonton.');
    }
    if (!window.MediaRecorder || typeof document.createElement('canvas').captureStream !== 'function') {
      return setError('Browser ini belum mendukung pemrosesan video lokal. Gunakan Chrome atau Edge versi terbaru.');
    }
    const captureSource = video.captureStream?.() || video.mozCaptureStream?.();
    if (!captureSource) return setError('Browser tidak dapat membaca stream video untuk diproses.');
    setError('');
    setProcessing(true);
    setProgress(0);
    setOutputFormat('');

    let canvasStream;
    let recorder;
    let rafId = 0;
    let stopped = false;
    try {
      video.pause();
      if (video.currentTime > 0) {
        await new Promise((resolve, reject) => {
          const onSeeked = () => { cleanup(); resolve(); };
          const onError = () => { cleanup(); reject(new Error('Gagal mengatur video ke awal.')); };
          const cleanup = () => {
            video.removeEventListener('seeked', onSeeked);
            video.removeEventListener('error', onError);
          };
          video.addEventListener('seeked', onSeeked, { once: true });
          video.addEventListener('error', onError, { once: true });
          video.currentTime = 0;
        });
      }

      const isCrop = mode === 'crop';
      const cropX = Math.max(0, Math.round(selection.x * video.videoWidth));
      const cropY = Math.max(0, Math.round(selection.y * video.videoHeight));
      const cropWidth = Math.max(1, Math.min(video.videoWidth - cropX, Math.round(selection.w * video.videoWidth)));
      const cropHeight = Math.max(1, Math.min(video.videoHeight - cropY, Math.round(selection.h * video.videoHeight)));

      const canvas = document.createElement('canvas');
      canvas.width = isCrop ? cropWidth : video.videoWidth;
      canvas.height = isCrop ? cropHeight : video.videoHeight;
      const context = canvas.getContext('2d', { alpha: false });
      if (!context) throw new Error('Tidak dapat membuat kanvas pemrosesan video.');

      canvasStream = canvas.captureStream(30);
      captureSource.getAudioTracks().forEach((track) => canvasStream.addTrack(track));

      const mimeCandidates = [
        'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
        'video/mp4',
        'video/webm;codecs=vp9,opus',
        'video/webm;codecs=vp8,opus',
        'video/webm',
      ];
      const mimeType = mimeCandidates.find((candidate) => MediaRecorder.isTypeSupported?.(candidate));
      if (!mimeType) throw new Error('Browser tidak menyediakan encoder MP4 atau WebM yang didukung.');

      recorder = new MediaRecorder(canvasStream, { mimeType, videoBitsPerSecond: 5_000_000 });
      const chunks = [];
      const completed = new Promise((resolve, reject) => {
        recorder.ondataavailable = (event) => { if (event.data?.size) chunks.push(event.data); };
        recorder.onerror = () => reject(new Error('Perekaman hasil video gagal. Coba kurangi durasi atau resolusi.'));
        recorder.onstop = resolve;
      });

      const stopRecording = () => {
        if (stopped) return;
        stopped = true;
        if (recorder?.state && recorder.state !== 'inactive') recorder.stop();
      };

      const x = Math.round(selection.x * video.videoWidth);
      const y = Math.round(selection.y * video.videoHeight);
      const width = Math.max(1, Math.round(selection.w * video.videoWidth));
      const height = Math.max(1, Math.round(selection.h * video.videoHeight));
      let lastProgress = -1;

      const drawFrame = () => {
        if (stopped) return;
        if (video.ended) {
          stopRecording();
          return;
        }
        context.filter = 'none';
        if (isCrop) {
          // Keep only the selected rectangle. Watermarks outside this area
          // are removed by cropping the frame, not covered with blur.
          context.drawImage(video, cropX, cropY, cropWidth, cropHeight, 0, 0, canvas.width, canvas.height);
        } else {
          context.drawImage(video, 0, 0, canvas.width, canvas.height);
          context.save();
          context.beginPath();
          context.rect(x, y, width, height);
          context.clip();
          context.filter = `blur(${blurStrength}px)`;
          context.drawImage(video, 0, 0, canvas.width, canvas.height);
          context.restore();
        }
        const nextProgress = Number.isFinite(video.duration) && video.duration > 0
          ? Math.min(1, video.currentTime / video.duration)
          : 0;
        const percent = Math.floor(nextProgress * 100);
        if (percent !== lastProgress) {
          lastProgress = percent;
          setProgress(percent);
        }
        rafId = window.requestAnimationFrame(drawFrame);
      };

      video.addEventListener('ended', stopRecording, { once: true });
      recorder.start(250);
      await video.play();
      drawFrame();
      await completed;
      window.cancelAnimationFrame(rafId);

      const actualMime = recorder.mimeType || mimeType;
      const blob = new Blob(chunks, { type: actualMime });
      if (!blob.size) throw new Error('File hasil kosong. Pastikan video dapat diputar sampai selesai.');
      const extension = actualMime.includes('mp4') ? 'mp4' : 'webm';
      setOutputFormat(extension.toUpperCase());
      const outputName = isCrop ? 'mujabot-video-cropped-no-watermark' : 'mujabot-video-watermark-blurred';
      downloadBlob(blob, `${outputName}.${extension}`);
      toast(isCrop
        ? `Area video di luar crop dipotong. File diunduh sebagai ${extension.toUpperCase()}.`
        : `Area watermark disamarkan. File diunduh sebagai ${extension.toUpperCase()}.`);
    } catch (processingError) {
      window.cancelAnimationFrame(rafId);
      setError(processingError.message || 'Pemrosesan video gagal.');
    } finally {
      try { video.pause(); } catch {}
      try { if (recorder?.state && recorder.state !== 'inactive') recorder.stop(); } catch {}
      captureSource.getTracks().forEach((track) => track.stop());
      canvasStream?.getTracks().forEach((track) => track.stop());
      setProcessing(false);
    }
  };

  return (
    <div className="modal-backdrop fixed inset-0 z-[95] flex items-center justify-center p-3 sm:p-6" onMouseDown={(event) => { if (event.target === event.currentTarget && !processing) onClose(); }}>
      <div className="glass-panel flex max-h-[94vh] w-full max-w-5xl flex-col overflow-y-auto rounded-[28px] bg-neutral-950/90 p-4 shadow-2xl backdrop-blur-3xl sm:p-6">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <div className="mb-2 flex items-center gap-2 text-[10px] font-extrabold uppercase tracking-[.22em] text-emerald-300/75"><span className="h-1.5 w-1.5 rounded-full bg-lime-300" /> MUJABOT LOCAL VIDEO TOOL</div>
            <h2 className="font-display text-2xl font-bold text-white">Hapus / Samarkan Watermark</h2>
            <p className="mt-1 max-w-2xl text-xs leading-5 text-white/45">Pilih crop untuk membuang bagian tepi video yang memuat watermark, atau blur untuk menyamarkannya. Pemrosesan dilakukan lokal di browser.</p>
          </div>
          <button onClick={onClose} disabled={processing} className="rounded-xl border border-white/15 bg-white/[.04] p-2 text-white/60 hover:bg-white/10 disabled:opacity-40" aria-label="Tutup"><X size={18} /></button>
        </div>

        <div className="mx-auto w-full max-w-3xl">
          <div ref={stageRef} className="relative w-full overflow-hidden rounded-2xl border border-white/10 bg-black" style={{ aspectRatio: `${dimensions.width}/${dimensions.height}` }}>
            <video ref={videoRef} src={src} controls={!selecting && !processing} playsInline preload="metadata" onLoadedMetadata={(event) => setDimensions({ width: event.currentTarget.videoWidth || 16, height: event.currentTarget.videoHeight || 9 })} className="absolute inset-0 h-full w-full object-contain" />
            {selecting && <div className="absolute inset-0 z-10 cursor-crosshair touch-none" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp} />}
            {selection && <div className={`pointer-events-none absolute z-20 border-2 border-lime-300 bg-emerald-300/20 ${mode === 'crop' ? 'shadow-[0_0_0_9999px_rgba(0,0,0,.58)]' : 'shadow-[0_0_0_9999px_rgba(0,0,0,.10)]'}`} style={{ left: `${selection.x * 100}%`, top: `${selection.y * 100}%`, width: `${selection.w * 100}%`, height: `${selection.h * 100}%` }} />}
            {processing && <div className="absolute inset-x-0 bottom-0 z-30 h-1.5 bg-white/10"><div className="h-full bg-gradient-to-r from-emerald-400 to-lime-300 transition-[width]" style={{ width: `${progress}%` }} /></div>}
          </div>
        </div>

        <div className="mt-4 space-y-3">
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => { setMode('crop'); setSelection(null); setSelecting(false); setError(''); }} disabled={processing} className={`glass-button ${mode === 'crop' ? '!border-emerald-300/40 !bg-emerald-300/10 !text-emerald-100' : ''}`}>Hapus dengan crop</button>
            <button type="button" onClick={() => { setMode('blur'); setSelection(null); setSelecting(false); setError(''); }} disabled={processing} className={`glass-button ${mode === 'blur' ? '!border-emerald-300/40 !bg-emerald-300/10 !text-emerald-100' : ''}`}>Samarkan dengan blur</button>
          </div>
          <div className="grid gap-3 md:grid-cols-[1fr_auto] md:items-center">
            <div className="rounded-2xl border border-white/10 bg-black/20 p-3.5">
              {mode === 'crop' ? (
                <><p className="text-xs font-bold text-white/80">Area video yang dipertahankan</p><p className="mt-1 text-[10px] leading-5 text-white/35">Tarik kotak pada bagian video yang ingin disimpan. Watermark harus berada di luar kotak, biasanya di sudut atau tepi video.</p></>
              ) : (
                <><div className="flex items-center justify-between gap-3"><label className="text-xs font-bold text-white/80">Kekuatan blur</label><span className="text-xs font-bold text-lime-200">{blurStrength}px</span></div><input type="range" min="8" max="42" step="2" value={blurStrength} onChange={(event) => setBlurStrength(Number(event.target.value))} disabled={processing} className="range-slider mt-3 w-full" /><p className="mt-1 text-[10px] text-white/35">Pilih area kecil yang menutupi watermark, bukan seluruh objek penting.</p></>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <button onClick={() => { setSelection(null); setSelecting(true); }} disabled={processing} className="glass-button">{selection ? 'Pilih ulang area' : mode === 'crop' ? 'Pilih area yang disimpan' : 'Tandai area watermark'}</button>
              <button onClick={processVideo} disabled={processing || !selection} className="primary-button">{processing ? <LoaderCircle size={15} className="animate-spin" /> : <ShieldCheck size={15} />} {processing ? `Memproses ${progress}%` : mode === 'crop' ? 'Crop & Download' : 'Blur & Download'}</button>
            </div>
          </div>
        </div>

        <div className="mt-3 rounded-xl border border-amber-300/15 bg-amber-300/[.045] p-3 text-[10px] leading-5 text-amber-100/65">
          <b>Catatan format:</b> MP4 akan digunakan jika browser mendukung encoder MP4; jika tidak, hasilnya WebM. Audio asli disertakan jika tersedia. Mode crop benar-benar membuang bagian frame di luar kotak, tetapi dapat mengubah komposisi dan rasio video. Mode blur hanya menyamarkan area; AI inpainting untuk merekonstruksi latar belum terintegrasi. Gunakan hanya pada video yang kamu miliki atau berhak edit.
        </div>
        {outputFormat && <p className="mt-3 text-xs font-semibold text-emerald-200">Format ekspor terakhir: {outputFormat}</p>}
        {error && <p className="mt-3 rounded-xl border border-rose-300/15 bg-rose-300/[.05] p-3 text-xs text-rose-100/80">{error}</p>}
      </div>
    </div>
  );
}

function ModuleGenerateVideo({ providerStatus = {}, health = {}, setHealth, toast }) {
  const [mode, setMode] = useState('t2v');
  const [reference, setReference] = useState(null);
  const [prompt, setPrompt] = useState('');
  const [ratio, setRatio] = useState(1);
  const [resolution, setResolution] = useState(720);
  const [duration, setDuration] = useState(8);
  const [submitting, setSubmitting] = useState(false);
  const [checking, setChecking] = useState(false);
  const [jobId, setJobId] = useState('');
  const [job, setJob] = useState(null);
  const [jobError, setJobError] = useState('');
  const [watermarkOpen, setWatermarkOpen] = useState(false);

  const refreshStatus = useCallback(async () => {
    setChecking(true);
    try {
      const response = await fetch('/api/engine/status', { cache: 'no-store' });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Gagal memeriksa status MUJABOT AI.');
      setHealth(data);
      return data;
    } catch (error) {
      toast(error.message || 'Gagal memeriksa status MUJABOT AI.', 'error');
      return null;
    } finally {
      setChecking(false);
    }
  }, [setHealth, toast]);

  useEffect(() => {
    if (!jobId) return undefined;
    let active = true;
    let timer;
    const startedAt = Date.now();

    const poll = async () => {
      if (!active) return;
      if (Date.now() - startedAt > 12 * 60 * 1000) {
        setJobError('Pemantauan melewati 12 menit. Periksa kembali Job ID melalui MUJABOT AI.');
        setJob((current) => current ? { ...current, status: 'timeout' } : current);
        return;
      }
      try {
        const response = await fetch(`/api/engine/video-status?id=${encodeURIComponent(jobId)}`, { cache: 'no-store' });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || `Pemeriksaan job gagal (HTTP ${response.status}).`);
        const nextJob = data.job;
        if (!nextJob) throw new Error('Respons MUJABOT AI tidak berisi status pekerjaan.');
        if (!active) return;
        setJob(nextJob);
        if (nextJob.status === 'done') {
          setJobError('');
          toast('Video MUJABOT AI selesai dan siap dipreview.', 'success');
          fetch('/api/engine/status', { cache: 'no-store' }).then((r) => r.json()).then((status) => { if (active) setHealth(status); }).catch(() => {});
          return;
        }
        if (nextJob.status === 'failed') {
          const message = nextJob.error || 'MUJABOT AI gagal membuat video. Kredit akan dikembalikan otomatis sesuai dokumentasi.';
          setJobError(message);
          toast(message, 'error');
          fetch('/api/engine/status', { cache: 'no-store' }).then((r) => r.json()).then((status) => { if (active) setHealth(status); }).catch(() => {});
          return;
        }
      } catch (error) {
        if (active) setJobError(error.message || 'Koneksi pemantauan terputus; MUJABOT akan mencoba lagi.');
      }
      if (active) timer = window.setTimeout(poll, 3000);
    };

    poll();
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [jobId, setHealth, toast]);

  const generate = async () => {
    if (!providerStatus.engine && !health.configured) {
      return toast('MUJABOT_ENGINE_KEY belum dipasang di Vercel Environment Variables.', 'error');
    }
    if (health.status === 'invalid_key') return toast('API Key MUJABOT AI ditolak. Periksa MUJABOT_ENGINE_KEY di Vercel.', 'error');
    if (!prompt.trim()) return toast('Tuliskan prompt video terlebih dahulu.', 'error');
    if (mode !== 't2v' && !reference) return toast('Mode ini membutuhkan satu gambar referensi.', 'error');

    setSubmitting(true);
    setJob(null);
    setJobId('');
    setJobError('');
    try {
      const imageDataUrl = mode === 't2v' ? null : await compressReferenceImageForVideo(reference);
      const response = await fetch('/api/engine/video', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          prompt: prompt.trim(),
          ratio,
          resolution,
          duration,
          imageDataUrl,
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || `Server MUJABOT merespons HTTP ${response.status}.`);
      if (!payload.jobId) throw new Error('MUJABOT AI tidak mengembalikan Job ID.');
      setJobId(payload.jobId);
      setJob({
        id: payload.jobId,
        status: payload.status || 'queued',
        mode: payload.mode || mode,
        model_label: payload.modelLabel || 'Omni Flash 1.2',
        progress: 'Menunggu antrean MUJABOT AI…',
        credit_cost: payload.creditCost,
        credit_balance: payload.creditBalance,
        est_seconds: payload.estimatedSeconds,
      });
      toast(`Video masuk antrean. Job ID: ${payload.jobId}`, 'success');
    } catch (error) {
      toast(error.message || 'Gagal mengirim permintaan video.', 'error');
      setJobError(error.message || 'Gagal mengirim permintaan video.');
    } finally {
      setSubmitting(false);
    }
  };

  const busy = submitting || (jobId && job && !['done', 'failed', 'timeout'].includes(job.status));
  const statusLabel = job?.status === 'done' ? 'SELESAI' : job?.status === 'failed' ? 'GAGAL' : job?.status === 'timeout' ? 'TIMEOUT' : job ? String(job.status || 'QUEUED').toUpperCase() : 'BELUM ADA JOB';
  const videoPreviewUrl = jobId && job?.status === 'done'
    ? `/api/engine/video-download?id=${encodeURIComponent(jobId)}&inline=1`
    : '';

  return (
    <div className="grid gap-5 xl:grid-cols-[.88fr_1.12fr]">
      <div className="space-y-5">
        <GlassCard className="p-4 sm:p-6">
          <SectionHeading eyebrow="01 / MUJABOT AI" title="Koneksi MUJABOT AI" description="Status CONNECTED hanya memeriksa autentikasi dan saldo layanan video." />
          <div className="rounded-2xl border border-white/10 bg-black/20 p-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2"><span className={`h-2 w-2 rounded-full ${health.reachable ? 'bg-emerald-300 shadow-[0_0_10px_rgba(52,211,153,.8)]' : health.configured ? 'bg-amber-300' : 'bg-rose-300'}`} /><span className="text-sm font-bold text-white/85">MUJABOT AI API</span></div>
              <span className={`rounded-full px-2.5 py-1 text-[9px] font-extrabold ${health.reachable ? 'bg-emerald-300/10 text-emerald-200' : health.configured ? 'bg-amber-300/10 text-amber-200' : 'bg-rose-300/10 text-rose-200'}`}>{health.reachable ? 'CONNECTED' : health.configured ? 'CONFIGURED · CHECK' : 'NOT SET'}</span>
            </div>
            <div className="mt-3 rounded-xl border border-white/8 bg-white/[.025] p-3"><p className="text-[10px] text-white/35">Saldo kredit layanan video</p><p className="mt-1 font-display text-xl font-bold text-white">{typeof health.credit === 'number' ? health.credit.toFixed(2) : '—'}</p></div>{health.error && <p className="mt-3 text-[11px] leading-5 text-amber-200/75">{health.error}</p>}{health.note && <p className="mt-2 text-[10px] leading-4 text-white/35">{health.note}</p>}
            <button onClick={refreshStatus} disabled={checking} className="glass-button mt-3 w-full !rounded-xl !py-2.5 !text-xs">{checking ? <LoaderCircle size={14} className="animate-spin" /> : <RefreshCw size={14} />} Periksa koneksi dan saldo</button>
          </div>
        </GlassCard>

        <GlassCard className="p-4 sm:p-6">
          <SectionHeading eyebrow="02 / Video setup" title="Buat video AI" description="Menggunakan mesin video MUJABOT." />
          <label className="block"><span className="mb-1.5 block text-[10px] font-semibold text-white/45">Mode video</span><select value={mode} onChange={(event) => setMode(event.target.value)} className="glass-input w-full rounded-xl px-3 py-3 text-xs"><option value="t2v" className="bg-[#101a15]">Text to Video · dari prompt</option><option value="sfv" className="bg-[#101a15]">Start Frame to Video · animasikan 1 gambar</option><option value="i2v" className="bg-[#101a15]">Ingredients to Video · 1 gambar referensi</option></select></label>
          {mode !== 't2v' && <div className="mt-4"><UniversalImageInput image={reference} onChange={setReference} title="Gambar referensi video" description="Untuk mode Start Frame atau Ingredients to Video." /></div>}
          <div className="mt-4"><label className="mb-2 block text-sm font-bold text-white/85">Prompt video</label><textarea value={prompt} onChange={(event) => setPrompt(event.target.value)} maxLength={4000} placeholder="Contoh: cinematic camera push-in, soft morning light, natural movement, realistic details..." className="glass-input min-h-[145px] w-full resize-y rounded-[20px] p-4 text-sm leading-7" /><div className="mt-1 text-right text-[10px] text-white/30">{prompt.length}/4000 karakter</div></div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className="block"><span className="mb-1.5 block text-[10px] font-semibold text-white/45">Orientasi</span><select value={ratio} onChange={(event) => setRatio(Number(event.target.value))} className="glass-input w-full rounded-xl px-3 py-3 text-xs"><option value={1} className="bg-[#101a15]">Landscape · 16:9</option><option value={2} className="bg-[#101a15]">Portrait · 9:16</option></select></label>
            <label className="block"><span className="mb-1.5 block text-[10px] font-semibold text-white/45">Resolusi</span><select value={resolution} onChange={(event) => setResolution(Number(event.target.value))} className="glass-input w-full rounded-xl px-3 py-3 text-xs"><option value={720} className="bg-[#101a15]">720p</option><option value={1080} className="bg-[#101a15]">1080p</option></select></label>
          </div>
          <div className="mt-4 rounded-2xl border border-white/10 bg-black/20 p-4">
            <div className="mb-3 flex items-center justify-between"><label className="text-sm font-bold text-white/85">Durasi video</label><span className="rounded-xl border border-lime-300/25 bg-lime-300/10 px-3 py-1.5 font-display text-lg font-bold text-lime-200">{duration} detik</span></div>
            <input type="range" min="3" max="15" step="1" value={duration} onChange={(event) => setDuration(Number(event.target.value))} className="range-slider w-full cursor-pointer" />
            <div className="mt-1 flex justify-between text-[10px] text-white/35"><span>3 detik</span><span>15 detik</span></div>
          </div>
          <button onClick={generate} disabled={busy || !prompt.trim()} className="primary-button mt-5 w-full">{submitting ? <LoaderCircle size={17} className="animate-spin" /> : <Video size={17} />} {submitting ? 'Mengirim ke MUJABOT AI…' : busy ? 'Video sedang diproses…' : 'Mulai Generate Video'}</button>
          <p className="mt-3 text-center text-[10px] leading-4 text-white/35">Video dibuat secara asynchronous. MUJABOT memantau Job ID setiap 3 detik sampai selesai atau gagal.</p>
        </GlassCard>
      </div>

      <GlassCard className="flex min-h-[620px] flex-col p-4 sm:p-6">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div><div className="mb-2 flex items-center gap-2 text-[10px] font-extrabold uppercase tracking-[.22em] text-emerald-300/75"><span className="h-1.5 w-1.5 rounded-full bg-lime-300" /> 03 / Render status</div><h2 className="font-display text-2xl font-bold">Video preview</h2><p className="mt-1 text-sm text-white/45">Pantau antrean, lihat hasil, dan unduh video MP4.</p></div>
          {job && <span className={`rounded-full border px-3 py-1.5 text-[10px] font-bold ${job.status === 'done' ? 'border-emerald-300/25 bg-emerald-300/10 text-emerald-200' : job.status === 'failed' ? 'border-rose-300/25 bg-rose-300/10 text-rose-200' : 'border-white/10 bg-black/20 text-white/55'}`}>{statusLabel}</span>}
        </div>
        <div className="preview-frame relative flex min-h-[420px] flex-1 items-center justify-center overflow-hidden rounded-[22px] p-3">
          {submitting || (job && !['done', 'failed', 'timeout'].includes(job.status)) ? (
            <div className="relative flex min-h-[390px] w-full flex-col items-center justify-center overflow-hidden rounded-[17px]"><div className="shimmer absolute inset-0" /><div className="scan-line" /><div className="relative z-10 flex h-16 w-16 items-center justify-center rounded-2xl border border-emerald-300/25 bg-emerald-300/10 text-emerald-200 shadow-glow"><LoaderCircle size={28} className="animate-spin" /></div><p className="relative z-10 mt-5 text-sm font-bold text-white/80">{job?.status === 'processing' ? 'MUJABOT AI sedang membuat video…' : 'Menunggu antrean MUJABOT AI…'}</p><p className="relative z-10 mt-2 max-w-sm text-center text-xs text-white/40">{job?.progress || 'Status diperiksa otomatis setiap 3 detik.'}</p>{jobId && <p className="relative z-10 mt-3 rounded-full border border-white/10 bg-black/35 px-3 py-1.5 text-[10px] text-white/45">Job ID: {jobId}</p>}</div>
          ) : videoPreviewUrl ? (
            <video src={videoPreviewUrl} controls playsInline preload="metadata" className="max-h-[560px] w-full rounded-xl bg-black object-contain" />
          ) : job?.status === 'failed' || job?.status === 'timeout' ? (
            <div className="max-w-md px-5 text-center"><XCircle size={30} className="mx-auto text-rose-300" /><p className="mt-3 font-bold text-white/80">Video gagal dibuat</p><p className="mt-2 text-xs leading-5 text-rose-100/65">{jobError || job?.error || 'Periksa kembali API Key, izin model, dan saldo MUJABOT AI.'}</p>{jobId && <p className="mt-3 text-[10px] text-white/35">Job ID: {jobId}</p>}</div>
          ) : (
            <div className="max-w-xs text-center"><div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-[22px] border border-white/10 bg-white/[.04] text-white/25"><Film size={28} /></div><p className="font-bold text-white/55">Belum ada video</p><p className="mt-1 text-xs leading-5 text-white/30">Video yang selesai dibuat akan tampil di sini.</p></div>
          )}
        </div>
        {job && <div className="mt-4 grid gap-2 sm:grid-cols-2">
          <div className="rounded-xl border border-white/10 bg-black/20 p-3"><p className="text-[10px] text-white/35">Job ID</p><p className="mt-1 break-all text-xs font-semibold text-white/75">{jobId}</p></div>
          <div className="rounded-xl border border-white/10 bg-black/20 p-3"><p className="text-[10px] text-white/35">Model / mode</p><p className="mt-1 text-xs font-semibold text-white/75">{job.model_label || 'Omni Flash 1.2'} · {job.mode || mode}</p></div>
        </div>}
        {jobError && job?.status !== 'failed' && job?.status !== 'timeout' && <p className="mt-3 text-xs text-amber-200/75">{jobError}</p>}
        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <button onClick={() => refreshStatus()} disabled={checking} className="glass-button flex-1">{checking ? <LoaderCircle size={15} className="animate-spin" /> : <RefreshCw size={15} />} Perbarui status API</button>
          <button onClick={() => { if (jobId && job?.status === 'done') window.location.assign(`/api/engine/video-download?id=${encodeURIComponent(jobId)}`); }} disabled={!jobId || job?.status !== 'done'} className="glass-button flex-1"><Download size={15} /> Download MP4</button>
        </div>
        {job?.status === 'done' && <div className="mt-3 rounded-xl border border-emerald-300/15 bg-emerald-300/[.045] p-3"><div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div><p className="text-xs font-bold text-white/80">Hapus / Samarkan Watermark</p><p className="mt-1 text-[10px] leading-4 text-white/45">Crop untuk membuang bagian tepi yang memuat watermark, atau gunakan blur. Pemrosesan lokal di browser.</p></div><button type="button" onClick={() => setWatermarkOpen(true)} className="glass-button shrink-0"><ShieldCheck size={14} /> Buka alat watermark</button></div></div>}
        <p className="mt-3 text-[10px] leading-4 text-white/30">Catatan: video hasil tersedia sementara pada server penyedia. Unduh dan simpan video ke perangkat setelah proses selesai.</p>
      </GlassCard>
      {watermarkOpen && videoPreviewUrl && <VideoWatermarkTool src={videoPreviewUrl} onClose={() => setWatermarkOpen(false)} toast={toast} />}
    </div>
  );
}

function ModuleTTS({ apiKey, elevenKey, toast }) {
  const savedTtsPrefs = safeJson('mujabot_tts_preferences', {});
  const [engine, setEngine] = useState(savedTtsPrefs.engine || 'gemini');
  const [script, setScript] = useState('Selamat datang di MUJABOT. Ruang kreatif untuk mengubah ide, gambar, dan kata menjadi karya yang lebih hidup.');
  const [topic, setTopic] = useState('');
  const [style, setStyle] = useState(savedTtsPrefs.style || 'Suara natural, artikulasi jelas, tempo sedang, hangat dan percaya diri.');
  const [geminiVoice, setGeminiVoice] = useState(savedTtsPrefs.geminiVoice || 'Kore');
  const [elevenVoice, setElevenVoice] = useState(savedTtsPrefs.elevenVoice || ELEVEN_VOICES[0].id);
  const [customVoices, setCustomVoices] = useState(() => safeJson(STORAGE.voices, []));
  const [newVoiceName, setNewVoiceName] = useState('');
  const [newVoiceId, setNewVoiceId] = useState('');
  const [showManager, setShowManager] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [writing, setWriting] = useState(false);
  const [audioUrl, setAudioUrl] = useState('');
  const [audioBlob, setAudioBlob] = useState(null);
  const [audioFormat, setAudioFormat] = useState('WAV');

  const words = script.trim() ? script.trim().split(/\s+/).length : 0;
  const seconds = Math.max(0, Math.round(words / 145 * 60));
  const duration = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  const allVoices = [...ELEVEN_VOICES, ...customVoices];

  useEffect(() => () => revokeObjectUrl(audioUrl), [audioUrl]);
  useEffect(() => { writeStorage('mujabot_tts_preferences', JSON.stringify({ engine, style, geminiVoice, elevenVoice })); }, [engine, style, geminiVoice, elevenVoice]);

  const saveCustom = (next) => { setCustomVoices(next); writeStorage(STORAGE.voices, JSON.stringify(next)); };
  const addVoice = () => {
    if (!newVoiceName.trim() || !newVoiceId.trim()) return toast('Isi nama voice dan Voice ID terlebih dahulu.', 'error');
    if (allVoices.some((voice) => voice.id === newVoiceId.trim())) return toast('Voice ID tersebut sudah ada.', 'error');
    const next = [...customVoices, { name: newVoiceName.trim(), id: newVoiceId.trim(), custom: true }];
    saveCustom(next); setElevenVoice(newVoiceId.trim()); setNewVoiceName(''); setNewVoiceId(''); toast('Custom voice berhasil ditambahkan.');
  };

  const removeVoice = (id) => {
    saveCustom(customVoices.filter((voice) => voice.id !== id));
    if (elevenVoice === id) setElevenVoice(ELEVEN_VOICES[0].id);
    toast('Custom voice dihapus.');
  };

  const autoWrite = async () => {
    if (!apiKey) return toast('Masukkan Gemini API Key melalui API Settings.', 'error');
    if (!topic.trim()) return toast('Masukkan topik atau kata kunci untuk naskah.', 'error');
    setWriting(true);
    try { setScript(await generateAutoScript(apiKey, topic)); toast('Naskah voice-over berhasil dibuat.'); }
    catch (error) { toast(error.message || 'Gagal menulis naskah.', 'error'); }
    finally { setWriting(false); }
  };

  const generate = async () => {
    if (!script.trim()) return toast('Tulis naskah terlebih dahulu.', 'error');
    setGenerating(true); setAudioUrl(''); setAudioBlob(null);
    try {
      let blob;
      if (engine === 'gemini') {
        if (!apiKey) throw new Error('Masukkan Gemini API Key melalui API Settings.');
        const audio = await generateGeminiSpeech(apiKey, script, geminiVoice, style);
        blob = pcmToWavBlob(audio.base64, audio.mimeType);
        setAudioFormat('WAV');
      } else {
        if (!elevenKey) throw new Error('Masukkan ElevenLabs API Key melalui API Settings.');
        blob = await generateElevenLabsSpeech(elevenKey, elevenVoice, script);
        setAudioFormat('MP3');
      }
      const url = createObjectUrl(blob);
      setAudioBlob(blob); setAudioUrl(url); toast(`Audio ${engine === 'gemini' ? 'WAV' : 'MP3'} berhasil dibuat.`);
    } catch (error) { toast(error.message || 'Gagal membuat audio.', 'error'); }
    finally { setGenerating(false); }
  };

  return (
    <div className="grid gap-5 xl:grid-cols-[.9fr_1.1fr]">
      <div className="space-y-5">
        <GlassCard className="p-4 sm:p-6">
          <SectionHeading eyebrow="01 / Voice engine" title="Pilih mesin suara" description="Pilih engine sesuai kebutuhan voice-over yang ingin dibuat." />
          <div className="grid grid-cols-2 gap-2 rounded-2xl border border-white/10 bg-black/20 p-1.5">
            <button onClick={() => setEngine('gemini')} className={`flex items-center justify-center gap-2 rounded-xl px-3 py-3 text-xs font-bold transition ${engine === 'gemini' ? 'border border-emerald-300/25 bg-gradient-to-r from-emerald-500/20 to-lime-400/10 text-white shadow-glow' : 'text-white/45 hover:bg-white/5'}`}><Sparkles size={15} /> Gemini Flash</button>
            <button onClick={() => setEngine('elevenlabs')} className={`flex items-center justify-center gap-2 rounded-xl px-3 py-3 text-xs font-bold transition ${engine === 'elevenlabs' ? 'border border-emerald-300/25 bg-gradient-to-r from-emerald-500/20 to-lime-400/10 text-white shadow-glow' : 'text-white/45 hover:bg-white/5'}`}><AudioLines size={15} /> ElevenLabs</button>
          </div>
          {engine === 'gemini' ? <div className="mt-4 rounded-2xl border border-white/10 bg-black/15 p-4"><div className="flex items-center justify-between gap-3"><div><p className="text-sm font-bold text-white/85">Gemini Flash TTS</p><p className="mt-1 text-[11px] text-white/40">Output WAV · PCM to WAV converter</p></div><span className={`rounded-full px-2.5 py-1 text-[9px] font-bold ${apiKey ? 'bg-emerald-300/10 text-emerald-200' : 'bg-amber-300/10 text-amber-200'}`}>{apiKey ? 'API READY' : 'KEY NEEDED'}</span></div><label className="mb-2 mt-4 block text-xs font-bold text-white/65">Voice preset</label><div className="relative"><select value={geminiVoice} onChange={(e) => setGeminiVoice(e.target.value)} className="glass-input w-full appearance-none rounded-xl px-3 py-3 text-sm">{GEMINI_VOICES.map((voice) => <option key={voice} value={voice} className="bg-[#101a15]">{voice}</option>)}</select><ChevronDown size={16} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-white/40" /></div></div> : <div className="mt-4 rounded-2xl border border-white/10 bg-black/15 p-4"><div className="flex items-center justify-between gap-3"><div><p className="text-sm font-bold text-white/85">ElevenLabs Text-to-Speech</p><p className="mt-1 text-[11px] text-white/40">Output MP3 · multilingual v2</p></div><span className={`rounded-full px-2.5 py-1 text-[9px] font-bold ${elevenKey ? 'bg-emerald-300/10 text-emerald-200' : 'bg-amber-300/10 text-amber-200'}`}>{elevenKey ? 'API READY' : 'KEY NEEDED'}</span></div><label className="mb-2 mt-4 block text-xs font-bold text-white/65">Voice preset / custom voice</label><div className="relative"><select value={elevenVoice} onChange={(e) => setElevenVoice(e.target.value)} className="glass-input w-full appearance-none rounded-xl px-3 py-3 text-sm">{allVoices.map((voice) => <option key={voice.id} value={voice.id} className="bg-[#101a15]">{voice.name}{voice.custom ? ' · Custom' : ''}</option>)}</select><ChevronDown size={16} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-white/40" /></div><button onClick={() => setShowManager(!showManager)} className="mt-3 inline-flex items-center gap-1.5 text-xs font-bold text-emerald-200/80 hover:text-emerald-100"><Settings size={13} /> {showManager ? 'Tutup Voice Manager' : 'Kelola Custom Voice'} <ChevronDown size={13} className={showManager ? 'rotate-180' : ''} /></button>
            {showManager && <div className="mt-3 rounded-xl border border-white/10 bg-black/25 p-3"><p className="mb-3 text-xs font-bold text-white/75">Tambah custom voice</p><div className="grid gap-2 sm:grid-cols-2"><input value={newVoiceName} onChange={(e) => setNewVoiceName(e.target.value)} placeholder="Nama voice" className="glass-input rounded-xl px-3 py-2.5 text-xs" /><input value={newVoiceId} onChange={(e) => setNewVoiceId(e.target.value)} placeholder="Voice ID" className="glass-input rounded-xl px-3 py-2.5 text-xs" /></div><button onClick={addVoice} className="glass-button mt-2 w-full !rounded-xl !py-2 !text-xs"><Plus size={13} /> Tambahkan Voice</button>{customVoices.length > 0 && <div className="mt-3 space-y-2">{customVoices.map((voice) => <div key={voice.id} className="flex items-center justify-between gap-2 rounded-lg bg-white/[.035] px-3 py-2"><div className="min-w-0"><p className="truncate text-xs font-bold text-white/80">{voice.name}</p><p className="truncate text-[10px] text-white/35">{voice.id}</p></div><button onClick={() => removeVoice(voice.id)} className="rounded-lg p-1.5 text-white/35 hover:bg-rose-400/10 hover:text-rose-200" aria-label="Hapus voice"><Trash2 size={14} /></button></div>)}</div>}</div>}
          </div>}
        </GlassCard>

        <GlassCard className="p-4 sm:p-6">
          <SectionHeading eyebrow="02 / Script writer" title="AI Auto-Write" description="Buat atau rapikan naskah voice-over dari ide singkat." />
          <div className="flex flex-col gap-2 sm:flex-row"><input value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="Topik / kata kunci naskah…" className="glass-input min-w-0 flex-1 rounded-2xl px-4 py-3 text-sm" /><button onClick={autoWrite} disabled={writing || !topic.trim()} className="glass-button !border-emerald-300/20 !bg-emerald-400/10 !text-emerald-100">{writing ? <LoaderCircle size={15} className="animate-spin" /> : <WandSparkles size={15} />} Auto-Write</button></div>
          <label className="mb-2 mt-4 block text-xs font-bold text-white/65">Tone / style instruction</label><textarea value={style} onChange={(e) => setStyle(e.target.value)} placeholder="Contoh: suara ramah, tenang, tempo sedang…" className="glass-input min-h-[86px] w-full resize-y rounded-2xl p-3 text-xs leading-5" />
        </GlassCard>
      </div>

      <div className="space-y-5">
        <GlassCard className="p-4 sm:p-6">
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"><div><div className="mb-2 flex items-center gap-2 text-[10px] font-extrabold uppercase tracking-[.22em] text-emerald-300/75"><span className="h-1.5 w-1.5 rounded-full bg-lime-300" /> 03 / Voice script</div><h2 className="font-display text-2xl font-bold">Naskah suara</h2><p className="mt-1 text-sm text-white/45">Tulis teks yang ingin diubah menjadi audio.</p></div><div className="flex flex-wrap gap-2"><span className="rounded-full border border-white/10 bg-black/20 px-3 py-1.5 text-[10px] text-white/55"><b className="text-emerald-200">{script.length}</b> karakter</span><span className="rounded-full border border-white/10 bg-black/20 px-3 py-1.5 text-[10px] text-white/55"><b className="text-emerald-200">{words}</b> kata</span><span className="rounded-full border border-white/10 bg-black/20 px-3 py-1.5 text-[10px] text-white/55">± <b className="text-emerald-200">{duration}</b></span></div></div>
          <textarea value={script} onChange={(e) => setScript(e.target.value)} placeholder="Masukkan naskah di sini…" className="glass-input min-h-[230px] w-full resize-y rounded-[20px] p-4 text-sm leading-7" />
          <button onClick={generate} disabled={generating || !script.trim()} className="primary-button mt-4 w-full">{generating ? <LoaderCircle size={17} className="animate-spin" /> : <Mic2 size={17} />} {generating ? 'Membuat audio…' : `Generate Audio ${engine === 'gemini' ? 'WAV' : 'MP3'}`}</button>
        </GlassCard>

        <GlassCard className="p-4 sm:p-6">
          <div className="mb-4 flex items-center justify-between"><div><div className="mb-2 flex items-center gap-2 text-[10px] font-extrabold uppercase tracking-[.22em] text-emerald-300/75"><span className="h-1.5 w-1.5 rounded-full bg-lime-300" /> 04 / Audio output</div><h2 className="font-display text-2xl font-bold">Audio player</h2></div>{audioUrl && <span className="rounded-full border border-emerald-300/20 bg-emerald-300/10 px-3 py-1.5 text-[10px] font-bold text-emerald-200">{audioFormat} READY</span>}</div>
          {audioUrl ? <div className="rounded-[22px] border border-emerald-300/15 bg-gradient-to-br from-emerald-400/[.08] to-lime-300/[.035] p-4"><div className="mb-4 flex items-center gap-3"><div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-emerald-300/25 bg-emerald-300/10 text-emerald-200"><Volume2 size={20} /></div><div><p className="text-sm font-bold text-white/90">MUJABOT Voice Output</p><p className="mt-0.5 text-[10px] text-white/40">{engine === 'gemini' ? `Gemini · ${geminiVoice}` : `ElevenLabs · ${allVoices.find((voice) => voice.id === elevenVoice)?.name || 'Custom voice'}`}</p></div></div><audio controls src={audioUrl} className="audio-player">Browser tidak mendukung pemutar audio.</audio><button onClick={() => downloadBlob(audioBlob, `mujabot-voice.${audioFormat.toLowerCase()}`)} className="primary-button mt-4 w-full"><ArrowDownToLine size={16} /> Download Audio ({audioFormat})</button></div> : <div className="flex min-h-[170px] flex-col items-center justify-center rounded-[22px] border border-dashed border-white/10 bg-black/15 px-5 text-center"><div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-white/10 bg-white/[.04] text-white/25"><Volume2 size={22} /></div><p className="text-sm font-bold text-white/50">Belum ada audio</p><p className="mt-1 max-w-xs text-xs leading-5 text-white/30">Audio hasil generasi akan muncul di sini dan bisa diputar atau diunduh.</p></div>}
        </GlassCard>
      </div>
    </div>
  );
}

export default function App() {
  const params = new URLSearchParams(window.location.search);
  const embedMode = params.get('embed') === '1';
  const requestedTab = params.get('tab');
  const initialTab = NAV_ITEMS.some((item) => item.id === requestedTab) ? requestedTab : NAV_ITEMS[0].id;
  const [activeTab, setActiveTab] = useState(initialTab);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [geminiKey, setGeminiKey] = useState(() => readStorage(STORAGE.gemini));
  const [elevenKey, setElevenKey] = useState(() => readStorage(STORAGE.eleven));
  const [toasts, setToasts] = useState([]);
  const [providerStatus, setProviderStatus] = useState({ replicate: false, nexabot: false, engine: false });
  const [imageProvider, setImageProviderState] = useState(() => readStorage('mujabot_image_provider', 'nexabot') === 'replicate' ? 'replicate' : 'nexabot');
  const setImageProvider = (value) => {
    const next = value === 'replicate' ? 'replicate' : 'nexabot';
    setImageProviderState(next);
    writeStorage('mujabot_image_provider', next);
  };
  const [engineHealth, setEngineHealth] = useState({ configured: false, reachable: false, status: 'not_set', credit: null, error: null });

  const [descriptionImage, setDescriptionImage] = useState(null);
  const [descriptionPrompt, setDescriptionPrompt] = useState('');
  const [descriptionLoading, setDescriptionLoading] = useState(false);
  const [generateImageRef, setGenerateImageRef] = useState(null);
  const [generatePrompt, setGeneratePrompt] = useState('');
  const addToast = useCallback((message, type = 'success') => {
    const id = makeId();
    setToasts((current) => [...current, { id, message, type }]);
    window.setTimeout(() => setToasts((current) => current.filter((toast) => toast.id !== id)), 4200);
  }, []);

  useEffect(() => {
    const listener = (event) => addToast(event.detail?.message || 'Terjadi kesalahan.', event.detail?.type || 'error');
    window.addEventListener('mujabot-toast', listener);
    return () => window.removeEventListener('mujabot-toast', listener);
  }, [addToast]);

  useEffect(() => {
    let active = true;
    fetch('/api/image/providers', { cache: 'no-store' }).then((response) => response.json()).then((data) => { if (active && data.providers) setProviderStatus((current) => ({ ...current, ...data.providers })); }).catch(() => {});
    fetch('/api/engine/status', { cache: 'no-store' }).then((response) => response.json()).then((data) => { if (active) { setEngineHealth(data); if (data.configured) setProviderStatus((current) => ({ ...current, engine: true })); } }).catch(() => {});
    return () => { active = false; };
  }, []);

  const saveKeys = (gemini, eleven) => {
    setGeminiKey(gemini); setElevenKey(eleven);
    writeStorage(STORAGE.gemini, gemini); writeStorage(STORAGE.eleven, eleven);
    addToast('Pengaturan API berhasil disimpan.');
  };

  const switchTab = (tab) => { setActiveTab(tab); setSidebarOpen(false); };

  const sendToGenerate = () => {
    setGenerateImageRef(descriptionImage);
    setGeneratePrompt(descriptionPrompt);
    switchTab('generate');
    addToast('Gambar dan deskripsi dikirim ke Generate Gambar.');
  };

  const activeItem = NAV_ITEMS.find((item) => item.id === activeTab) || NAV_ITEMS[0];
  const geminiReady = Boolean(geminiKey);
  const elevenReady = Boolean(elevenKey);

  return (
    <div className="relative min-h-screen overflow-x-hidden">
      <div className="ambient-bg"><div className="ambient-orb" /></div>

      {!embedMode && <div className="sticky top-0 z-40 flex items-center justify-between border-b border-white/10 bg-[#050807]/75 px-4 py-3 backdrop-blur-2xl md:hidden"><div className="flex items-center gap-3"><div className="flex h-10 w-10 shrink-0 items-center justify-center bg-transparent"><img src="/mujabot-logo.webp" alt="Logo MUJABOT" className="h-10 w-10 object-contain bg-transparent" /></div><div className="font-display text-base font-bold tracking-tight">MUJA<span className="text-lime-300">BOT</span></div></div><button onClick={() => setSidebarOpen(true)} className="rounded-xl border border-white/15 bg-white/5 p-2.5 text-white/75"><Menu size={19} /></button></div>}

      <div className={`mx-auto flex w-full max-w-[1800px] ${embedMode ? 'min-h-screen' : 'min-h-screen md:gap-0'}`}>
        {!embedMode && <>
          <div className={`fixed inset-0 z-50 bg-black/65 backdrop-blur-sm transition-opacity md:hidden ${sidebarOpen ? 'visible opacity-100' : 'invisible opacity-0'}`} onClick={() => setSidebarOpen(false)} />
          <aside className={`glass-sidebar fixed inset-y-3 left-3 z-[60] flex w-[min(300px,calc(100vw-24px))] flex-col rounded-[28px] p-5 transition-transform duration-300 md:sticky md:top-4 md:mx-4 md:my-4 md:h-[calc(100vh-32px)] md:w-72 md:shrink-0 md:translate-x-0 ${sidebarOpen ? 'translate-x-0' : '-translate-x-[120%]'}`}>
            <div className="flex items-center justify-between"><div className="flex items-center gap-3"><div className="flex h-12 w-12 shrink-0 items-center justify-center bg-transparent"><img src="/mujabot-logo.webp" alt="Logo MUJABOT" className="h-12 w-12 object-contain bg-transparent" /></div><div className="font-display text-[22px] font-extrabold tracking-tight text-white">MUJA<span className="text-lime-300">BOT</span></div></div><button onClick={() => setSidebarOpen(false)} className="rounded-xl p-2 text-white/40 hover:bg-white/10 md:hidden"><X size={18} /></button></div>
            <div className="mt-10"><div className="mb-3 px-2 text-[9px] font-extrabold uppercase tracking-[.22em] text-white/30">Workspace</div><nav className="flex flex-col gap-2">{NAV_ITEMS.map((item) => { const Icon = item.icon; return <button key={item.id} onClick={() => switchTab(item.id)} className={`nav-item ${activeTab === item.id ? 'active' : ''}`}><Icon size={19} className={activeTab === item.id ? 'text-emerald-200' : 'text-white/45'} /><span className="flex-1"><span className="block">{item.label}</span><span className={`mt-0.5 block text-[10px] font-normal ${activeTab === item.id ? 'text-emerald-100/55' : 'text-white/30'}`}>{item.subtitle}</span></span><span className="nav-dot" /></button>; })}</nav></div>
            <div className="mt-auto space-y-3 pt-8"><div className="rounded-[20px] border border-white/10 bg-black/20 p-3.5"><div className="mb-3 flex items-center justify-between"><span className="text-[10px] font-bold uppercase tracking-[.15em] text-white/40">API Status</span><span className="flex items-center gap-1.5 text-[9px] font-bold text-white/35"><span className="h-1.5 w-1.5 rounded-full bg-emerald-300" /> CLIENT + SERVER</span></div><div className="space-y-2"><div className="flex items-center justify-between"><span className="flex items-center gap-2 text-xs text-white/65"><Sparkles size={13} /> Gemini</span><span className={`flex items-center gap-1 text-[10px] font-bold ${geminiReady ? 'text-emerald-200' : 'text-amber-200/75'}`}><span className={`h-1.5 w-1.5 rounded-full ${geminiReady ? 'bg-emerald-300' : 'bg-amber-300'}`} />{geminiReady ? 'ACTIVE' : 'NOT SET'}</span></div><div className="flex items-center justify-between"><span className="flex items-center gap-2 text-xs text-white/65"><AudioLines size={13} /> ElevenLabs</span><span className={`flex items-center gap-1 text-[10px] font-bold ${elevenReady ? 'text-emerald-200' : 'text-amber-200/75'}`}><span className={`h-1.5 w-1.5 rounded-full ${elevenReady ? 'bg-emerald-300' : 'bg-amber-300'}`} />{elevenReady ? 'ACTIVE' : 'NOT SET'}</span></div><div className="flex items-center justify-between"><span className="flex items-center gap-2 text-xs text-white/65"><Sparkles size={13} /> NexaBot Image</span><span className={`text-[10px] font-bold ${providerStatus.nexabot ? 'text-emerald-200' : 'text-amber-200/75'}`}>{providerStatus.nexabot ? 'CONFIGURED' : 'NOT SET'}</span></div><div className="flex items-center justify-between"><span className="flex items-center gap-2 text-xs text-white/65"><ImagePlus size={13} /> Replicate Image</span><span className={`text-[10px] font-bold ${providerStatus.replicate ? 'text-emerald-200' : 'text-amber-200/75'}`}>{providerStatus.replicate ? 'CONFIGURED' : 'NOT SET'}</span></div><div className="flex items-center justify-between"><span className="flex items-center gap-2 text-xs text-white/65"><Video size={13} /> MUJABOT Video</span><span className={`text-[10px] font-bold ${engineHealth.reachable ? 'text-emerald-200' : providerStatus.engine ? 'text-lime-200' : 'text-amber-200'}`}>{engineHealth.reachable ? 'CONNECTED' : providerStatus.engine ? 'CONFIGURED' : 'NOT SET'}</span></div></div></div><button onClick={() => setSettingsOpen(true)} className="glass-button w-full justify-start !rounded-2xl !py-3"><Settings size={16} /> API Settings <KeyRound size={14} className="ml-auto text-white/35" /></button><div className="px-2 pt-1 text-center text-[9px] text-white/25">MUJABOT STUDIO · v1.6.1</div></div>
          </aside>
        </>}

        <main className={`min-w-0 flex-1 ${embedMode ? 'px-3 py-4 sm:px-6 sm:py-6' : 'px-4 pb-10 pt-5 sm:px-6 md:py-8 md:pr-8 lg:px-8'}`}>
          {embedMode && <div className="glass-panel mb-5 flex flex-col gap-4 rounded-[24px] p-4 sm:flex-row sm:items-center sm:justify-between"><div className="flex items-center gap-3"><div className="flex h-10 w-10 shrink-0 items-center justify-center bg-transparent"><img src="/mujabot-logo.webp" alt="Logo MUJABOT" className="h-10 w-10 object-contain bg-transparent" /></div><div className="font-display text-lg font-extrabold">MUJA<span className="text-lime-300">BOT</span></div></div><div className="flex flex-wrap gap-1.5">{NAV_ITEMS.map((item) => <button key={item.id} onClick={() => switchTab(item.id)} className={`rounded-xl border px-3 py-2 text-[10px] font-bold transition ${activeTab === item.id ? 'border-emerald-300/30 bg-emerald-400/15 text-emerald-100' : 'border-white/10 bg-white/[.03] text-white/45 hover:bg-white/[.07]'}`}>{item.label.replace('App ', '')}</button>)}</div><button onClick={() => setSettingsOpen(true)} className="glass-button !rounded-xl !px-3 !py-2 !text-xs"><Settings size={14} /> API</button></div>}

          <header className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"><div><div className="mb-2 flex items-center gap-2 text-[10px] font-extrabold uppercase tracking-[.24em] text-emerald-300/75"><span className="h-1.5 w-1.5 rounded-full bg-lime-300 shadow-[0_0_12px_rgba(163,230,53,.8)]" /> MUJABOT CREATIVE WORKSPACE</div><h1 className="font-display text-3xl font-bold tracking-tight text-white sm:text-[38px]">{activeItem.label}</h1><p className="mt-1.5 text-sm text-white/45">{activeTab === 'description' ? 'Ubah gambar referensi menjadi deskripsi visual yang detail.' : activeTab === 'generate' ? 'Buat gambar dengan NexaBot Nano Banana Pro 2.1 atau Replicate FLUX.' : activeTab === 'pose' ? 'Hasilkan variasi gambar beserta deskripsi prompt setiap variasi.' : activeTab === 'tts' ? 'Bangun voice-over dari teks dengan mesin suara AI.' : activeTab === 'ai-tools' ? 'Buat caption, artikel, deskripsi produk, naskah, ide, dan prompt.' : 'Buat video AI, pantau job ID, preview, dan unduh hasil.'}</p></div><div className="flex items-center gap-2 self-start rounded-full border border-white/10 bg-white/[.035] px-3 py-2 text-[10px] font-semibold text-white/45 sm:self-auto"><span className="h-1.5 w-1.5 rounded-full bg-emerald-300 shadow-[0_0_9px_rgba(52,211,153,.9)]" /> WORKSPACE READY <span className="mx-1 text-white/15">/</span> <span className="text-emerald-100/70">{activeTab.toUpperCase()}</span></div></header>

          {activeTab === 'description' && <ModuleDescription image={descriptionImage} setImage={setDescriptionImage} prompt={descriptionPrompt} setPrompt={setDescriptionPrompt} apiKey={geminiKey} loading={descriptionLoading} setLoading={setDescriptionLoading} toast={addToast} sendToGenerate={sendToGenerate} provider={imageProvider} setProvider={setImageProvider} providerStatus={providerStatus} />}
           {activeTab === 'generate' && <ModuleGenerate image={generateImageRef} setImage={setGenerateImageRef} prompt={generatePrompt} setPrompt={setGeneratePrompt} toast={addToast} providerStatus={providerStatus} provider={imageProvider} setProvider={setImageProvider} />}
           {activeTab === 'pose' && <ModulePose image={generateImageRef} setImage={setGenerateImageRef} apiKey={geminiKey} toast={addToast} provider={imageProvider} setProvider={setImageProvider} providerStatus={providerStatus} />}
                    {activeTab === 'tts' && <ModuleTTS apiKey={geminiKey} elevenKey={elevenKey} toast={addToast} />}
          {activeTab === 'video' && <ModuleGenerateVideo providerStatus={providerStatus} health={engineHealth} setHealth={setEngineHealth} toast={addToast} />}
          {activeTab === 'ai-tools' && <ModuleAITools apiKey={geminiKey} toast={addToast} />}

          <footer className="mt-8 flex flex-col gap-2 border-t border-white/[.07] pt-4 text-[10px] text-white/25 sm:flex-row sm:items-center sm:justify-between"><span>© {new Date().getFullYear()} MUJABOT · Mujahiid | MujaBot</span><span>NexaBot Nano Banana + Replicate FLUX · Secure Vercel API</span></footer>
        </main>
      </div>

      <ApiSettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} geminiKey={geminiKey} elevenKey={elevenKey} onSave={saveKeys} toast={addToast} providerStatus={providerStatus} engineHealth={engineHealth} />
      <ToastStack toasts={toasts} removeToast={(id) => setToasts((current) => current.filter((toast) => toast.id !== id))} />
    </div>
  );
}
