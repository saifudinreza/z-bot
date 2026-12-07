// Teks hasil transkrip -> { intent, args }, atau null kalau tidak diawali kata panggilan.
// Fungsi murni (tanpa Discord, tanpa AI) supaya gampang diuji dengan daftar contoh.
// Sengaja TIDAK ada intent moderasi: suara bisa ditiru atau salah dengar.

// Variasi salah dengar "Zare". Tambahkan di sini kalau spike menemukan yang lain.
const WAKE_WORDS = new Set(['zare', 'sare', 'jare', 'zara', 'zarre', 'zahre', 'zaré']);

const LEADING_FILLERS = new Set(['tolong', 'coba']);
const TRAILING_FILLERS = new Set(['dong', 'donk', 'ya', 'yah', 'deh', 'nih', 'aja', 'sih']);

const UNITS = ['nol', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan'];
const VOLUME_STEP = 10;

// Pola yang lebih spesifik ditaruh lebih dulu ("stop dulu" = jeda, "stop" = stop).
const SIMPLE_INTENTS = [
  ['pause', /^(stop dulu|(jeda|pause)( dulu)?( lagunya| lagu| musiknya| musik)?)$/],
  ['resume', /^(lanjut|lanjutkan|lanjutin|resume)( lagunya| lagu| musiknya| musik)?$/],
  ['skip', /^((skip|lewati|lewatin|next)( lagunya| lagu ini| lagu)?|(lagu )?(berikutnya|selanjutnya)|ganti lagu)$/],
  ['stop', /^(stop|berhenti|(stop|matikan|matiin) (musik|musiknya|lagu|lagunya))$/],
];

const normalize = (text) =>
  String(text ?? '')
    .toLowerCase()
    // Tanda hubung dan apostrof dipertahankan karena bagian dari judul ("hati-hati").
    .replace(/[^\p{L}\p{N}\s'-]/gu, ' ')
    .replace(/(^|\s)['-]+|['-]+(\s|$)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

// "50", "lima puluh", "dua puluh lima" -> angka 0-100, selain itu null.
function parseNumber(text) {
  if (/^\d+$/.test(text)) return Number(text) <= 100 ? Number(text) : null;
  if (text === 'seratus') return 100;
  if (text === 'sepuluh') return 10;
  if (text === 'sebelas') return 11;

  const unit = (word) => UNITS.indexOf(word);
  const words = text.split(' ');
  if (words.length === 1) return unit(words[0]) >= 0 ? unit(words[0]) : null;
  if (unit(words[0]) < 2) return null;
  if (words.length === 2 && words[1] === 'belas') return 10 + unit(words[0]);
  if (words[1] !== 'puluh') return null;
  if (words.length === 2) return unit(words[0]) * 10;
  return words.length === 3 && unit(words[2]) > 0 ? unit(words[0]) * 10 + unit(words[2]) : null;
}

function parseVolume(command) {
  if (/^((kecilin|kecilkan|pelanin|pelankan)( volume| volumenya| suara| suaranya)?|volume (turun|kecilin))$/.test(command)) {
    return { delta: -VOLUME_STEP };
  }
  if (/^((gedein|gedekan|besarin|besarkan|kerasin|keraskan)( volume| volumenya| suara| suaranya)?|volume (naik|gedein))$/.test(command)) {
    return { delta: VOLUME_STEP };
  }
  const match = command.match(/^volume(?:nya)?(?: ke| jadi)? (.+?)(?: persen)?$/);
  const value = match ? parseNumber(match[1]) : null;
  return value === null ? null : { value };
}

function parseCommand(words) {
  while (LEADING_FILLERS.has(words[0])) words.shift();

  // Judul lagu bisa berakhiran "aja" atau "ya", jadi hanya "dong" yang dibuang.
  const play = words.join(' ').match(/^(?:putar|putarkan|puter|puterin|play|setel)(?: lagu)? (.+?)(?: dong| donk)?$/);
  if (play) return { intent: 'play', args: { query: play[1] } };

  while (TRAILING_FILLERS.has(words.at(-1))) words.pop();
  const command = words.join(' ');

  for (const [intent, pattern] of SIMPLE_INTENTS) {
    if (pattern.test(command)) return { intent, args: {} };
  }

  const volume = parseVolume(command);
  if (volume) return { intent: 'volume', args: volume };

  const invite = command.match(/^(?:ajak|ajakin) (?:squad|skuad|skuat) (.+)$/);
  if (invite) return { intent: 'ajak', args: { squad: invite[1] } };

  return { intent: 'unknown', args: {} };
}

function parseIntent(text) {
  const [wake, ...words] = normalize(text).split(' ');
  return WAKE_WORDS.has(wake) ? parseCommand(words) : null;
}

module.exports = { parseIntent, normalize, parseNumber, WAKE_WORDS };
