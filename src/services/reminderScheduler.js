// Pengingat "Nanti". Datanya di database, jadi yang jatuh tempo saat bot mati
// tetap terkirim begitu bot hidup lagi (setTimeout per pengingat akan hilang).
const { RESTJSONErrorCodes } = require('discord.js');
const inviteRepo = require('../repositories/inviteRepo');
const dmSettingsRepo = require('../repositories/dmSettingsRepo');
const inviteService = require('./inviteService');
const scheduleService = require('./scheduleService');
const logger = require('../lib/logger');
const { safeText } = require('../lib/replies');
const { queueDm } = require('../lib/dmQueue');

const REMIND_AFTER_MS = 15 * 60 * 1000;
const TICK_MS = 30 * 1000;

let timer = null;
let running = false;
let stopping = false;
let current = null;
let currentSchedule = null;

async function tick(client) {
  // Tick sebelumnya masih mengirim: jangan ditumpuk.
  if (running) return;
  running = true;
  try {
    for (const due of inviteRepo.getDueReminders(Date.now())) {
      // Bot sedang dimatikan: sisanya dikirim setelah hidup lagi.
      if (stopping) break;
      // Ditandai SEBELUM dikirim, supaya tidak terkirim dua kali.
      // Gagal juga kalau user sudah ganti jawaban sementara antrean berjalan.
      if (!inviteRepo.markReminded(due.invite_id, due.user_id, Date.now())) continue;
      if (!dmSettingsRepo.isDmEnabled(due.user_id)) continue;

      try {
        const name = await inviteService.displayName(client, due.guild_id, due.inviter_id);
        await queueDm(() =>
          client.users.send(due.user_id, {
            content: `⏰ Jadi ikut mabar sama **${safeText(name)}**? (${due.mode}, ${safeText(due.time_text)})`,
            components: [inviteService.answerRow('ingat', due.invite_id, ['gas', 'tidak'])],
          }),
        );
      } catch (error) {
        if (error.code !== RESTJSONErrorCodes.CannotSendMessagesToThisUser) {
          logger.error(`Gagal mengirim pengingat ke user ${due.user_id}`, error);
        }
      }
    }
  } finally {
    running = false;
  }
}

function start(client) {
  clearInterval(timer);
  stopping = false;
  // Jadwal mabar dijalankan terpisah, supaya antrean DM pengingat tidak menundanya.
  const run = () => {
    current ??= tick(client)
      .catch((error) => logger.error('Error di penjadwal pengingat', error))
      .finally(() => {
        current = null;
      });
    currentSchedule ??= scheduleService
      .runDue(client, Date.now(), () => stopping)
      .catch((error) => logger.error('Error di jadwal mabar', error))
      .finally(() => {
        currentSchedule = null;
      });
  };
  timer = setInterval(run, TICK_MS);
  run();
}

// Mengembalikan pengiriman yang sedang jalan. Harus ditunggu sebelum client ditutup,
// karena pengingat dan jadwalnya sudah ditandai terkirim.
function stop() {
  stopping = true;
  clearInterval(timer);
  timer = null;
  return Promise.all([current, currentSchedule]);
}

module.exports = { start, stop, tick, REMIND_AFTER_MS };
