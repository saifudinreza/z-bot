// Speech-to-text lewat Groq (Whisper, punya free tier). Dipanggil pakai fetch bawaan, tanpa SDK.
const ENDPOINT = 'https://api.groq.com/openai/v1/audio/transcriptions';
const MODEL = 'whisper-large-v3-turbo';
const TIMEOUT_MS = 5000;
// Petunjuk kosakata. Sengaja tidak diawali "Zare": kalau Whisper menyalin petunjuk ini saat
// hening, hasilnya tidak akan dianggap perintah.
const PROMPT = 'Kosakata: Zare, putar, skip, jeda, lanjut, stop, volume, ajak squad.';
// Di atas ini Whisper sendiri menganggap potongannya bukan ucapan.
const NO_SPEECH_LIMIT = 0.6;

// Gagal = throw. Tidak ada retry: perintah suara yang terlambat tidak berguna.
async function transcribe(wav, { apiKey, fetchImpl = fetch } = {}) {
  const form = new FormData();
  form.set('file', new Blob([wav], { type: 'audio/wav' }), 'ucapan.wav');
  form.set('model', MODEL);
  form.set('language', 'id');
  form.set('prompt', PROMPT);
  form.set('response_format', 'verbose_json');
  form.set('temperature', '0');

  const response = await fetchImpl(ENDPOINT, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}` },
    body: form,
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  // Isi balasan error tidak ikut dicatat, cukup statusnya.
  if (!response.ok) {
    throw Object.assign(new Error(`STT menjawab HTTP ${response.status}`), { status: response.status });
  }

  const { text = '', segments = [] } = await response.json();
  const silent = segments.length > 0 && segments.every((s) => s.no_speech_prob > NO_SPEECH_LIMIT);
  return { text: silent ? '' : text.trim() };
}

module.exports = { transcribe };
