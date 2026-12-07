// Backup database harian. Dicek tiap jam (bukan timer 24 jam), jadi bot yang sering
// restart tetap dapat backup hari itu.
const fs = require('node:fs');
const path = require('node:path');
const db = require('../lib/db');
const logger = require('../lib/logger');

const KEEP = 7;
const TICK_MS = 60 * 60 * 1000;
const FILE_PATTERN = /^zare-\d{4}-\d{2}-\d{2}\.db$/;
const BACKUP_DIR = path.join(path.dirname(db.name), 'backups');

// 'sv-SE' menghasilkan format YYYY-MM-DD.
const dateFormat = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Jakarta', dateStyle: 'short' });

let timer = null;
let current = null;

async function backupIfMissing({ dir = BACKUP_DIR, now = new Date() } = {}) {
  const file = path.join(dir, `zare-${dateFormat.format(now)}.db`);
  if (fs.existsSync(file)) return;

  fs.mkdirSync(dir, { recursive: true });
  // Ditulis ke file sementara dulu: backup yang terputus tidak boleh dianggap backup hari ini.
  const temp = `${file}.tmp`;
  // Buang sisa backup terputus, termasuk dari hari lain.
  for (const name of fs.readdirSync(dir).filter((n) => n.endsWith('.db.tmp'))) {
    fs.rmSync(path.join(dir, name), { force: true });
  }
  // API backup SQLite, bukan salin file: aman walau database sedang dipakai.
  await db.backup(temp);
  fs.renameSync(temp, file);
  logger.info(`Backup database dibuat: ${path.basename(file)}`);

  const old = fs.readdirSync(dir).filter((name) => FILE_PATTERN.test(name)).sort().reverse().slice(KEEP);
  for (const name of old) fs.rmSync(path.join(dir, name), { force: true });
}

function run() {
  if (current) return;
  current = backupIfMissing()
    .catch((error) => logger.error('Backup database gagal', error))
    .finally(() => {
      current = null;
    });
}

function start() {
  clearInterval(timer);
  timer = setInterval(run, TICK_MS);
  run();
}

// Mengembalikan backup yang sedang jalan, supaya shutdown menunggunya sebelum menutup database.
function stop() {
  clearInterval(timer);
  timer = null;
  return current;
}

module.exports = { start, stop, backupIfMissing };
