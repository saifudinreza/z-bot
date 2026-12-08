const { Client, Collection } = require('discord.js');
const config = require('./config');
const logger = require('./lib/logger');
const { loadCommands, loadButtons, loadEvents, drainEvents } = require('./lib/loader');
const { createShutdown, waitAtMost } = require('./lib/shutdown');

const client = new Client({
  intents: config.intents,
  // Default aman: pesan Z bot tidak mem-ping siapa pun kecuali diizinkan per pesan.
  allowedMentions: { parse: [] },
});

// Database dibuka paling awal: kalau gagal, bot harus berhenti, bukan jalan setengah.
const db = require('./lib/db');

// Dimuat sebelum handler proses dipasang, supaya error saat startup tetap menghentikan bot.
client.commands = new Collection(loadCommands().commands.map((c) => [c.data.name, c]));
client.buttons = new Collection(loadButtons().map((b) => [b.prefix, b]));
loadEvents(client);

client.on('error', (error) => logger.error('Error dari client Discord', error));
client.on('warn', (message) => logger.warn(message));
process.on('unhandledRejection', (error) => logger.error('Unhandled rejection', error));
// Setelah exception tak tertangkap, state bot tidak bisa dipercaya. Keluar supaya
// process manager (Fase 5) bisa menyalakan ulang.
process.on('uncaughtException', (error) => {
  logger.error('Uncaught exception, bot dimatikan', error);
  process.exitCode = 1;
  // Paksa keluar kalau masih ada yang menahan proses.
  setTimeout(() => process.exit(1), 2000).unref();
  client.destroy().catch((destroyError) => logger.error('Gagal menutup client', destroyError));
});

// Urutan penting: tunggu pekerjaan yang masih jalan, lalu tutup koneksi Discord,
// database paling akhir. Batas tunggu di bawah batas shutdown (10 detik).
const shutdown = createShutdown([
  () =>
    waitAtMost(
      Promise.all([
        require('./services/reminderScheduler').stop(),
        require('./services/backupScheduler').stop(),
        drainEvents(),
      ]),
      7000,
    ),
  () => client.destroy(),
  () => db.close(),
]);
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

client.login(config.token).catch(async (error) => {
  logger.error(`Gagal login ke Discord: ${error.message}`);
  // Bukan process.exit(): di Windows itu bisa memicu crash libuv saat koneksi masih ditutup.
  process.exitCode = 1;
  await client.destroy();
});
