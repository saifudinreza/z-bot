// Waktu WIB. Jam sistem server tidak dipakai langsung karena VPS biasanya UTC.
const format = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Asia/Jakarta',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  weekday: 'short',
  hourCycle: 'h23',
});
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
// WIB tidak mengenal daylight saving, jadi selisihnya tetap.
const OFFSET_MS = 7 * 60 * 60 * 1000;

function wibParts(now = Date.now()) {
  const part = Object.fromEntries(format.formatToParts(now).map((p) => [p.type, p.value]));
  return {
    date: `${part.year}-${part.month}-${part.day}`,
    weekday: WEEKDAYS.indexOf(part.weekday),
    minutes: Number(part.hour) * 60 + Number(part.minute),
  };
}

// Awal periode (Unix ms) menurut kalender WIB. Minggu dimulai hari Senin.
function periodStart(period, now = Date.now()) {
  if (period === 'semua') return 0;
  const local = new Date(now + OFFSET_MS);
  const daysBack = period === 'bulan' ? local.getUTCDate() - 1 : (local.getUTCDay() + 6) % 7;
  return Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() - daysBack) - OFFSET_MS;
}

module.exports = { wibParts, periodStart };
