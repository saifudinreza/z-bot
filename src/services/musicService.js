// Seluruh logika musik. Command, tombol, dan nanti perintah suara (Fase 6) memanggil fungsi
// di sini, jadi tidak ada yang bergantung pada objek interaksi.
const { QueryType, QueueRepeatMode } = require('discord-player');
const { UserError } = require('../lib/userError');
const { getPlayer } = require('../music/player');
const { assertAllowed, canJoin } = require('../music/guards');
const { cleanText } = require('../music/ui');

// Fase 6 perlu mendengar suara, jadi nilai ini nanti bisa diubah.
const SELF_DEAF = true;
const START_VOLUME = 50;
const LEAVE_COOLDOWN_MS = 3 * 60 * 1000;
const MAX_PLAYLIST = 100;
const MAX_QUEUE = 200;
const SOUNDCLOUD_HOSTS = new Set(['soundcloud.com', 'www.soundcloud.com', 'm.soundcloud.com', 'on.soundcloud.com']);

const LOOP_MODES = { off: QueueRepeatMode.OFF, track: QueueRepeatMode.TRACK, queue: QueueRepeatMode.QUEUE };

// Judul biasa dicari di SoundCloud. Link hanya diterima kalau memang milik SoundCloud.
function parseQuery(input) {
  const query = input.trim();
  if (!/^(https?:\/\/|www\.|(m\.|on\.)?soundcloud\.com\/)/i.test(query)) {
    return { query, searchEngine: QueryType.SOUNDCLOUD_SEARCH };
  }

  let url;
  try {
    url = new URL(/^https?:\/\//i.test(query) ? query : `https://${query}`);
  } catch {
    throw new UserError('Link-nya nggak valid.');
  }
  if (!SOUNDCLOUD_HOSTS.has(url.hostname)) throw new UserError('Aku cuma bisa link SoundCloud ya.');
  url.protocol = 'https:';
  return { query: url.href, searchEngine: QueryType.AUTO };
}

// Dua /play bersamaan di server yang sama diproses bergantian.
const locks = new Map();
function withGuildLock(guildId, task) {
  const run = (locks.get(guildId) ?? Promise.resolve()).then(task);
  locks.set(guildId, run.catch(() => {}));
  return run;
}

async function play({ member, textChannel, query }) {
  const player = getPlayer();
  const parsed = parseQuery(query);
  const result = await player.search(parsed.query, {
    searchEngine: parsed.searchEngine,
    requestedBy: member.user,
  });
  if (result.isEmpty()) {
    throw new UserError(`Lagu **${cleanText(query)}** nggak ketemu. Coba judul lain atau link SoundCloud.`);
  }

  return withGuildLock(member.guild.id, async () => {
    // Dicek lagi: user bisa pindah channel selama pencarian berjalan.
    assertAllowed(canJoin(member));

    const existing = player.nodes.get(member.guild.id);
    const room = MAX_QUEUE - (existing?.size ?? 0);
    if (room <= 0) throw new UserError(`Antrean penuh (maksimal ${MAX_QUEUE} lagu).`);

    const { playlist } = result;
    if (playlist) playlist.tracks = playlist.tracks.slice(0, Math.min(MAX_PLAYLIST, room));
    const queued = Boolean(existing?.currentTrack);

    try {
      const { track, queue } = await player.play(member.voice.channel, result, {
        nodeOptions: {
          metadata: { channel: textChannel, resumeLoop: null },
          volume: START_VOLUME,
          selfDeaf: SELF_DEAF,
          leaveOnEmpty: true,
          leaveOnEmptyCooldown: LEAVE_COOLDOWN_MS,
          leaveOnEnd: true,
          leaveOnEndCooldown: LEAVE_COOLDOWN_MS,
          maxHistorySize: 50,
        },
      });
      return {
        track,
        queued,
        position: queued && !playlist ? queue.node.getTrackPosition(track) + 1 : null,
        playlist: playlist ? { title: playlist.title, count: playlist.tracks.length } : null,
      };
    } catch (error) {
      // Gagal connect: jangan tinggalkan antrean kosong yang menggantung.
      if (!existing) player.nodes.get(member.guild.id)?.delete();
      throw error;
    }
  });
}

function activeQueue(guildId) {
  const queue = getPlayer().nodes.get(guildId);
  if (!queue?.currentTrack) throw new UserError('Nggak ada lagu yang lagi diputar.');
  return queue;
}

function skip(guildId) {
  const queue = activeQueue(guildId);
  const track = queue.currentTrack;
  // Loop "Lagu" akan memutar ulang lagu yang di-skip. Matikan sebentar,
  // dikembalikan saat lagu berikutnya mulai.
  if (queue.repeatMode === QueueRepeatMode.TRACK) {
    queue.metadata.resumeLoop = queue.repeatMode;
    queue.setRepeatMode(QueueRepeatMode.OFF);
  }
  // Lagu yang sedang dijeda tidak pernah selesai, jadi lanjutkan dulu.
  if (queue.node.isPaused()) queue.node.setPaused(false);
  queue.node.skip();
  return track;
}

function pause(guildId) {
  const queue = activeQueue(guildId);
  if (queue.node.isPaused()) throw new UserError('Udah dijeda dari tadi.');
  queue.node.setPaused(true);
}

function resume(guildId) {
  const queue = activeQueue(guildId);
  if (!queue.node.isPaused()) throw new UserError('Lagunya nggak lagi dijeda.');
  queue.node.setPaused(false);
}

// Mengembalikan true kalau sekarang dijeda.
function togglePause(guildId) {
  const queue = activeQueue(guildId);
  const paused = !queue.node.isPaused();
  queue.node.setPaused(paused);
  return paused;
}

function stop(guildId) {
  activeQueue(guildId).delete();
}

async function leave(guild) {
  const queue = getPlayer().nodes.get(guild.id);
  const voice = guild.members.me.voice;
  if (!queue && !voice.channelId) throw new UserError('Aku lagi nggak di voice.');
  queue?.delete();
  // Bisa terjadi tanpa antrean, misalnya setelah bot restart.
  if (!queue) await voice.disconnect();
}

function loopName(queue) {
  const mode = queue.metadata?.resumeLoop ?? queue.repeatMode;
  return Object.keys(LOOP_MODES).find((name) => LOOP_MODES[name] === mode) ?? 'off';
}

// null kalau tidak ada lagu yang diputar.
function getQueue(guildId) {
  const queue = getPlayer().nodes.get(guildId);
  if (!queue?.currentTrack) return null;
  return {
    current: queue.currentTrack,
    tracks: queue.tracks.toArray(),
    loop: loopName(queue),
    volume: queue.node.volume,
    progressBar: queue.node.createProgressBar(),
  };
}

function setVolume(guildId, value) {
  activeQueue(guildId).node.setVolume(value);
}

function setLoop(guildId, mode) {
  const queue = activeQueue(guildId);
  queue.metadata.resumeLoop = null;
  queue.setRepeatMode(LOOP_MODES[mode]);
}

module.exports = { play, skip, pause, resume, togglePause, stop, leave, getQueue, setVolume, setLoop, parseQuery };
