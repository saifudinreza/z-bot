// Mematikan bot dengan rapi. Apa saja yang ditutup ditentukan pemanggil (index.js),
// jadi file ini tidak perlu tahu detail tiap fitur.
const logger = require('./logger');

const TIMEOUT_MS = 10_000;

// Menunggu pekerjaan yang masih jalan, tapi tidak selamanya (misal menunggu tombol diklik).
function waitAtMost(work, ms) {
  let timer;
  const limit = new Promise((resolve) => {
    timer = setTimeout(resolve, ms);
  });
  return Promise.race([work, limit]).finally(() => clearTimeout(timer));
}

function createShutdown(steps, { timeoutMs = TIMEOUT_MS, exit = process.exit } = {}) {
  let started = false;

  return async function shutdown(signal) {
    // Sinyal bisa datang berulang (Ctrl+C dua kali).
    if (started) return;
    started = true;
    logger.info(`Z bot dimatikan... (${signal})`);

    const forced = setTimeout(() => {
      logger.error('Shutdown terlalu lama, dipaksa keluar');
      exit(1);
    }, timeoutMs);

    let code = 0;
    for (const step of steps) {
      // Satu langkah gagal tidak boleh membuat database tidak ditutup.
      try {
        await step();
      } catch (error) {
        code = 1;
        logger.error('Ada langkah shutdown yang gagal', error);
      }
    }

    clearTimeout(forced);
    // Bukan langsung exit: di Windows itu bisa memicu crash libuv saat koneksi masih ditutup.
    // Timer hanya jalan kalau masih ada yang menahan proses.
    process.exitCode = code;
    setTimeout(() => exit(code), 2000).unref();
  };
}

module.exports = { createShutdown, waitAtMost };
