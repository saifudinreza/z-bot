// Satu player untuk seluruh bot, plus semua listener event-nya.
const { Player, QueueRepeatMode } = require('discord-player');
const { SoundCloudExtractor } = require('@discord-player/extractor');
const logger = require('../lib/logger');
const { cleanText, nowPlayingMessage } = require('./ui');
const { attachReceiver } = require('../voice/receiver');

const LEAVE_COOLDOWN_MS = 3 * 60 * 1000;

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

// Loop "Lagu" akan memutar ulang lagu yang di-skip atau rusak. Dimatikan sementara,
// lalu dikembalikan saat lagu berikutnya mulai.
function suspendTrackLoop(queue) {
  if (queue.repeatMode !== QueueRepeatMode.TRACK) return;
  queue.metadata.resumeLoop = queue.repeatMode;
  queue.setRepeatMode(QueueRepeatMode.OFF);
}

// Mengembalikan mode loop yang dimatikan sementara.
function restoreLoop(queue) {
  const mode = queue.metadata?.resumeLoop;
  if (mode == null) return;
  queue.metadata.resumeLoop = null;
  queue.setRepeatMode(mode);
}

// Lagu yang sudah diumumkan per server, supaya loop tidak mengirim pesan baru tiap putaran.
const announced = new Map();

function clearNowPlaying(guildId) {
  announced.delete(guildId);
  replaceNowPlaying(guildId);
}

// Timer "antrean habis" dibuat sendiri: timer leaveOnEnd bawaan tidak pernah dibatalkan,
// jadi bisa mengeluarkan Zare terlalu cepat setelah lagu baru ditambahkan.
const idleTimers = new Map();

function cancelIdleLeave(guildId) {
  clearTimeout(idleTimers.get(guildId));
  idleTimers.delete(guildId);
}

function scheduleIdleLeave(queue) {
  const guildId = queue.guild.id;
  cancelIdleLeave(guildId);
  const timer = setTimeout(() => {
    idleTimers.delete(guildId);
    if (!queue.deleted && !queue.currentTrack) queue.delete();
  }, LEAVE_COOLDOWN_MS);
  idleTimers.set(guildId, timer.unref());
}

function reportFailedTrack(queue, track, error) {
  logger.error(`Gagal memutar "${track?.title}"`, error);
  // Lagu rusak yang di-loop akan error terus tanpa henti.
  if (queue.size === 0) {
    queue.metadata.resumeLoop = null;
    queue.setRepeatMode(QueueRepeatMode.OFF);
  } else {
    suspendTrackLoop(queue);
  }
  notify(queue, `⚠️ Lagu **${cleanText(track?.title)}** gagal diputar, lanjut ke berikutnya.`);
}

function registerEvents(events) {
  // Dipasang sejak awal koneksi supaya /dengar tahu suara siapa yang masuk.
  events.on('connection', (queue) => attachReceiver(queue.dispatcher.voiceConnection));

  events.on('playerStart', (queue, track) => {
    cancelIdleLeave(queue.guild.id);
    restoreLoop(queue);
    if (announced.get(queue.guild.id) === track.id) return;
    announced.set(queue.guild.id, track.id);
    replaceNowPlaying(queue.guild.id, () => queue.metadata?.channel?.send(nowPlayingMessage(track)));
  });

  events.on('audioTrackAdd', (queue) => cancelIdleLeave(queue.guild.id));
  events.on('audioTracksAdd', (queue) => cancelIdleLeave(queue.guild.id));

  // Gagal mengambil stream.
  events.on('playerError', (queue, error, track) => reportFailedTrack(queue, track, error));
  // Stream putus saat buffering atau diputar datang lewat sini, dengan lagunya di error.resource.
  events.on('error', (queue, error) => {
    const track = error.resource?.metadata;
    if (track) return reportFailedTrack(queue, track, error);
    return logger.error(`Error antrean musik di server ${queue.guild.id}`, error);
  });

  events.on('emptyQueue', (queue) => {
    restoreLoop(queue);
    clearNowPlaying(queue.guild.id);
    scheduleIdleLeave(queue);
  });
  events.on('emptyChannel', (queue) => notify(queue, 'Voice kosong, aku cabut dulu 👋'));
  // Dipanggil untuk semua cara antrean berakhir: stop, leave, auto-leave, atau diputus admin.
  events.on('queueDelete', (queue) => {
    cancelIdleLeave(queue.guild.id);
    clearNowPlaying(queue.guild.id);
  });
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

module.exports = { LEAVE_COOLDOWN_MS, setupPlayer, getPlayer, registerEvents, suspendTrackLoop };
