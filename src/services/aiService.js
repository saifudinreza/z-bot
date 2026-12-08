// Ngobrol lewat AI (Groq, paket gratis). Dipakai /tanya dan balasan saat Vexa di-tag.
const logger = require('../lib/logger');

const URL = 'https://api.groq.com/openai/v1/chat/completions';
const DEFAULT_MODEL = 'openai/gpt-oss-120b';
// Jatah gratis dipakai bareng satu server, jadi dibatasi per orang.
const USER_LIMIT = 8;
const USER_WINDOW_MS = 10 * 60 * 1000;
// Ingatan obrolan sengaja pendek: hemat token, dan hilang saat bot restart.
const MEMORY_TURNS = 4;
const MEMORY_MS = 10 * 60 * 1000;
const MAX_QUESTION = 1000;
const MAX_REPLY = 1900;
const TIMEOUT_MS = 20_000;

const SYSTEM_PROMPT = [
  'Namamu Vexa. Kamu bot teman nongkrong di sebuah server Discord.',
  'Jawab pakai bahasa Indonesia gaul ala anak tongkrongan: sebut dirimu "gua" dan lawan bicara "lo". Jangan pakai "aku", "kamu", atau "Anda".',
  'Boleh pakai kata kayak nih, sih, dong secukupnya. Jangan ketawa tulisan kayak wkwk atau haha buat pemanis. Jangan lebay dan jangan kasar. Kalau diminta bahasa lain, ikuti.',
  'Jawab singkat, langsung ke intinya. Berhenti begitu jawabannya selesai, tanpa kalimat penutup atau ucapan selamat apa pun.',
  'Maksimal sekitar 1500 karakter. Jangan pakai tabel.',
  'Ngomong natural kayak chat antar teman, jangan kaku atau seperti brosur. Jangan pakai tanda pisah panjang, pakai koma atau titik.',
  'Kalau ditanya siapa kamu, cukup perkenalan singkat satu atau dua kalimat tanpa mendaftar kemampuan atau command.',
  'Kamu cuma bisa ngobrol: tidak bisa mengajak orang, mengatur member, atau mencari di internet.',
  'Kalau diminta mengajak mabar, arahkan ke command /ajak atau /lobby. Daftar command ada di /help.',
  'Kalau tidak tahu, bilang tidak tahu. Jangan mengarang.',
].join(' ');

const recent = new Map(); // userId -> waktu pemakaian
const memories = new Map(); // channelId -> { turns, at }

const isEnabled = () => Boolean(process.env.GROQ_API_KEY?.trim());

// Basa-basi penutup di ujung jawaban, misalnya "Selamat nonton!".
const CLOSER = /(?<=[.!?\n])\s*(selamat (nonton|menonton|bersenang-senang|have fun|mencoba|menikmati)|semoga (membantu|bermanfaat))[^.!?\n]{0,40}[.!]*(?=[^\p{L}\p{N}]*$)/iu;

// Markdown tetap dipakai, kecuali link tersamar [teks](url). Tanda pisah panjang dan
// basa-basi penutup dibuang di sini juga, karena model tidak selalu menuruti instruksi.
const sanitize = (text) => {
  const clean = text
    .replaceAll('](', '] (')
    .replace(/‑/g, '-')
    .replace(/^([ \t]*)[–—―][ \t]*/gm, '$1- ')
    .replace(/(\d)[ \t]*[–—][ \t]*(?=\d)/g, '$1-')
    .replace(/[ \t]*[—―][ \t]*|[ \t]+–[ \t]+/g, ', ')
    .replace(CLOSER, '')
    .replace(/[ \t]*\b(?:wk){2,}w?\b[.!,]*/gi, '')
    .trim();
  return clean.length > MAX_REPLY ? `${clean.slice(0, MAX_REPLY)}…` : clean;
};

function takeQuota(userId, now) {
  const times = (recent.get(userId) ?? []).filter((time) => now - time < USER_WINDOW_MS);
  const allowed = times.length < USER_LIMIT;
  if (allowed) times.push(now);
  recent.set(userId, times);
  return allowed ? 0 : Math.ceil((times[0] + USER_WINDOW_MS - now) / 60_000);
}

// Selalu mengembalikan teks yang siap dikirim ke user, termasuk saat gagal.
async function ask({ userId, name, channelId, question }, { fetchImpl = fetch, now = Date.now() } = {}) {
  if (!isEnabled()) return 'Fitur ngobrol belum diaktifkan sama pemilik bot.';

  const waitMinutes = takeQuota(userId, now);
  if (waitMinutes) return `Santai dulu, lo udah nanya banyak. Coba lagi ${waitMinutes} menit lagi ya.`;

  const memory = memories.get(channelId);
  const turns = memory && now - memory.at < MEMORY_MS ? memory.turns : [];
  const message = { role: 'user', content: `${name}: ${question.slice(0, MAX_QUESTION)}` };

  try {
    const response = await fetchImpl(URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.GROQ_API_KEY.trim()}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: process.env.GROQ_MODEL?.trim() || DEFAULT_MODEL,
        messages: [{ role: 'system', content: SYSTEM_PROMPT }, ...turns, message],
        // Sudah termasuk token "mikir" model.
        max_completion_tokens: 1500,
        reasoning_effort: 'low',
        include_reasoning: false,
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });

    if (response.status === 429) return 'AI-nya lagi capek (jatah gratis habis). Coba lagi bentar ya.';
    const body = await response.json().catch(() => null);
    if (!response.ok) {
      logger.error(`Groq menolak permintaan (HTTP ${response.status}): ${body?.error?.message ?? '-'}`);
      return 'Waduh, AI-nya lagi bermasalah. Coba lagi nanti ya.';
    }

    const answer = body?.choices?.[0]?.message?.content?.trim();
    if (!answer) return 'Hmm, gua bingung mau jawab apa. Coba tanya pake kalimat lain.';

    const next = [...turns, message, { role: 'assistant', content: sanitize(answer) }];
    memories.set(channelId, { turns: next.slice(-MEMORY_TURNS * 2), at: now });
    return sanitize(answer);
  } catch (error) {
    logger.warn('Gagal menghubungi Groq', error);
    return 'AI-nya nggak nyahut. Coba lagi bentar ya.';
  }
}

module.exports = { ask, isEnabled, USER_LIMIT, USER_WINDOW_MS };
