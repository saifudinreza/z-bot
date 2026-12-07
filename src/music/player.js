// Satu player untuk seluruh bot, plus semua listener event-nya.
const { Player, QueueRepeatMode } = require('discord-player');
const { SoundCloudExtractor } = require('@discord-player/extractor');
const logger = require('../lib/logger');
const { cleanText, nowPlayingMessage } = require('./ui');
const { attachReceiver } = require('../voice/receiver');

let player = null;

const getPlayer = () => player;

// Pesan "Now playing" terakhir per server. Boleh hilang saat restart, antrean juga ikut hilang.
const nowPlaying = new Map();
const chains = new Map();

// Mematikan tombol pesan lama, lalu (opsional) mengirim yang baru. Diantre per server
// supaya dua lagu yang mulai berdekatan tidak meninggalkan dua pesan bertombol.
function replaceNowPlaying(guildId, send) {
  const next = (chains.get(guildId) ?? Promise.resolve())
    .then(async () => {
      const old = nowPlaying.get(guildId);
      nowPlaying.delete(guildId);
      await old?.edit({ components: [] }).catch((error) => logger.warn('Gagal mematikan tombol lama', error));
      const message = await send?.();
      if (message) nowPlaying.set(guildId, message);
    })
    .catch((error) => logger.warn('Gagal mengirim pesan Now playing', error));
  chains.set(guildId, next);
}

function notify(queue, content) {
  queue.metadata?.channel?.send({ content })?.catch((error) => logger.warn('Gagal mengirim pesan musik', error));
}

// Mengembalikan mode loop yang dimatikan sementara oleh skip (lihat musicService.skip).
function restoreLoop(queue) {
  const mode = queue.metadata?.resumeLoop;
  if (mode == null) return;
  queue.metadata.resumeLoop = null;
  queue.setRepeatMode(mode);
}

function registerEvents(events) {
  // Dipasang sejak awal koneksi supaya /dengar tahu suara siapa yang masuk.
  events.on('connection', (queue) => attachReceiver(queue.dispatcher.voiceConnection));

  events.on('playerStart', (queue, track) => {
    restoreLoop(queue);
    replaceNowPlaying(queue.guild.id, () => queue.metadata?.channel?.send(nowPlayingMessage(track)));
  });

  events.on('playerError', (queue, error, track) => {
    logger.error(`Gagal memutar "${track?.title}"`, error);
    // Lagu rusak yang di-loop akan error terus tanpa henti.
    if (queue.repeatMode === QueueRepeatMode.TRACK || queue.size === 0) queue.setRepeatMode(QueueRepeatMode.OFF);
    notify(queue, `⚠️ Lagu **${cleanText(track?.title)}** gagal diputar, lanjut ke berikutnya.`);
  });

  events.on('error', (queue, error) => logger.error(`Error antrean musik di server ${queue.guild.id}`, error));
  events.on('emptyQueue', (queue) => {
    restoreLoop(queue);
    replaceNowPlaying(queue.guild.id);
  });
  events.on('emptyChannel', (queue) => notify(queue, 'Voice kosong, aku cabut dulu 👋'));
  // Dipanggil untuk semua cara antrean berakhir: stop, leave, auto-leave, atau diputus admin.
  events.on('queueDelete', (queue) => replaceNowPlaying(queue.guild.id));
}

async function setupPlayer(client) {
  // Tanpa cache pencarian: musicService memotong daftar playlist, jangan sampai hasil itu dipakai ulang.
  player = new Player(client, { queryCache: null });
  player.on('error', (error) => logger.error('Error player musik', error));
  registerEvents(player.events);

  // Sengaja hanya SoundCloud. AttachmentExtractor bisa mengambil URL apa pun dan membaca
  // file lokal, jadi member bisa menyalahgunakannya lewat /play.
  const extractor = await player.extractors.register(SoundCloudExtractor, {});
  if (!extractor) throw new Error('Extractor SoundCloud gagal diaktifkan');
  logger.info('Player musik siap (extractor: SoundCloud)');
}

module.exports = { setupPlayer, getPlayer };
