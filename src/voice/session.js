// Mode dengar per server. Hanya di memori: setelah restart selalu mati.
const { joinVoiceChannel, getVoiceConnection } = require('discord-player');
const logger = require('../lib/logger');
const { UserError } = require('../lib/userError');
const { safeText } = require('../lib/replies');
const { getPlayer } = require('../music/player');
const voiceRepo = require('../repositories/voiceRepo');
const { attachReceiver, listen } = require('./receiver');
const { toWav } = require('./audio');
const stt = require('./stt');
const { parseIntent, normalize } = require('./intentParser');
const { runIntent } = require('./commandRunner');

const IDLE_MS = 10 * 60 * 1000;
const DAILY_LIMIT_SECONDS = 60 * 60;
const MAX_PARALLEL = 2;
const MAX_PENDING = 4;
const UNKNOWN_COOLDOWN_MS = 30 * 1000;
const RATE_NOTICE_COOLDOWN_MS = 60 * 1000;

const ANNOUNCEMENT = [
  '🔴 **Zare sedang mendengarkan** di channel ini. Bilang "Zare, ..." untuk memberi perintah.',
  'Ucapan di channel ini dikirim ke layanan transkrip pihak ketiga (Groq). Zare tidak merekam atau menyimpannya.',
  'Nggak mau didengar? `/dengar abaikan-aku`. Matikan dengan `/dengar off`.',
].join('\n');

const sessions = new Map();

// Hari menurut WIB, format YYYY-MM-DD.
const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Jakarta' }).format(new Date());
const quotaLeft = (seconds = 0) => voiceRepo.getUsage(today()).seconds + seconds <= DAILY_LIMIT_SECONDS;

const isListening = (guildId) => sessions.has(guildId);

function say(channel, content) {
  return channel.send({ content, allowedMentions: { parse: [] } });
}

const trySay = (channel, content) =>
  say(channel, content).catch((error) => logger.warn('Gagal mengirim pesan mode dengar', error));

function armIdleTimer(session) {
  clearTimeout(session.idleTimer);
  session.idleTimer = setTimeout(() => stop(session.guild.id, 'Udah 10 menit nggak ada perintah.'), IDLE_MS);
  session.idleTimer.unref();
}

// Koneksi voice dipakai bersama dengan musik. discord-player mengelompokkannya per ID bot.
function openConnection(channel) {
  const group = channel.client.user.id;
  const existing = getVoiceConnection(channel.guild.id, group);
  if (existing && existing.state.status !== 'destroyed') {
    const receiver = attachReceiver(existing);
    existing.rejoin({ ...existing.joinConfig, channelId: channel.id, selfDeaf: false });
    return { connection: existing, receiver };
  }

  const connection = joinVoiceChannel({
    guildId: channel.guild.id,
    channelId: channel.id,
    adapterCreator: channel.guild.voiceAdapterCreator,
    selfDeaf: false,
    group,
  });
  return { connection, receiver: attachReceiver(connection) };
}

// Selesai mendengar: tuli lagi kalau musik jalan, keluar voice kalau tidak.
function releaseConnection({ guild, connection }) {
  if (connection.state.status === 'destroyed') return;
  if (getPlayer()?.nodes.get(guild.id)) {
    connection.rejoin({ ...connection.joinConfig, selfDeaf: true });
  } else {
    connection.destroy();
  }
}

// Pengumuman di chat voice wajib berhasil terkirim sebelum Zare mulai mendengar.
async function start({ channel, apiKey }) {
  const { guild } = channel;
  if (sessions.has(guild.id)) throw new UserError('Aku udah mendengarkan dari tadi.');
  if (!quotaLeft()) throw new UserError('Kuota suara hari ini habis. Coba lagi besok.');

  const session = { guild, channel, apiKey, pending: [], active: 0, unknownAt: new Map(), notified: new Set() };
  // Dipesan dulu supaya dua /dengar on bersamaan tidak jalan dobel.
  sessions.set(guild.id, session);
  try {
    await say(channel, ANNOUNCEMENT).catch(() => {
      throw new UserError('Aku nggak bisa kirim pengumuman di chat voice channel itu, jadi nggak jadi mendengarkan.');
    });
    // /dengar off atau Zare keluar voice selama pengumuman dikirim.
    if (sessions.get(guild.id) !== session) return;

    const { connection, receiver } = openConnection(channel);
    session.connection = connection;
    session.onConnectionState = (_old, state) => {
      if (state.status === 'destroyed') stop(guild.id, 'Aku keluar dari voice.');
    };
    connection.on('stateChange', session.onConnectionState);
    session.stopListening = listen(receiver, {
      shouldCapture: (userId) => canHear(session, userId),
      onUtterance: (utterance) => enqueue(session, utterance),
    });
    armIdleTimer(session);
    logger.info(`Mode dengar menyala di server ${guild.id}`);
  } catch (error) {
    sessions.delete(guild.id);
    throw error;
  }
}

// Mengembalikan false kalau memang tidak sedang mendengar.
function stop(guildId, reason) {
  const session = sessions.get(guildId);
  if (!session) return false;
  sessions.delete(guildId);

  clearTimeout(session.idleTimer);
  session.pending.length = 0;
  session.stopListening?.();
  if (session.connection) {
    session.connection.off('stateChange', session.onConnectionState);
    releaseConnection(session);
  }
  trySay(session.channel, `⚪ Zare berhenti mendengarkan.${reason ? ` ${reason}` : ''}`);
  logger.info(`Mode dengar mati di server ${guildId}`);
  return true;
}

// Hanya manusia yang ada di channel itu dan tidak menolak didengarkan.
function canHear(session, userId) {
  const member = session.guild.members.cache.get(userId);
  return Boolean(member && !member.user.bot && member.voice.channelId === session.channel.id) && !voiceRepo.isIgnored(userId);
}

function enqueue(session, utterance) {
  session.pending.push(utterance);
  // Yang paling lama dibuang: perintah basi tidak berguna.
  if (session.pending.length > MAX_PENDING) session.pending.shift();
  drain(session);
}

function drain(session) {
  while (session.active < MAX_PARALLEL && session.pending.length > 0) {
    const utterance = session.pending.shift();
    session.active += 1;
    processUtterance(session, utterance)
      .catch((error) => logger.warn('Gagal memproses perintah suara', error))
      .finally(() => {
        session.active -= 1;
        drain(session);
      });
  }
}

async function processUtterance(session, { userId, pcm, seconds }) {
  const stillOn = () => sessions.get(session.guild.id) === session;
  if (!stillOn() || !canHear(session, userId)) return;
  if (!quotaLeft(seconds)) {
    stop(session.guild.id, 'Kuota suara hari ini habis.');
    return;
  }

  // Transkrip boleh paralel, tapi perintah dijalankan sesuai urutan diucapkan.
  const previous = session.turn ?? Promise.resolve();
  let release;
  session.turn = new Promise((resolve) => {
    release = resolve;
  });
  try {
    const text = await transcribeCounted(session, pcm, seconds);
    const command = parseIntent(text);
    // Bukan untuk Zare: dibuang begitu saja, tidak dicatat di mana pun.
    if (!command) return;
    await previous;
    if (!stillOn() || !canHear(session, userId)) return;
    await execute(session, userId, text, command);
  } finally {
    previous.then(release);
  }
}

function recordUsage(seconds) {
  const day = today();
  voiceRepo.addUsage(day, seconds);
  const usage = voiceRepo.getUsage(day);
  logger.info(`STT hari ini: ${Math.round(usage.seconds)} detik audio, ${usage.requests} request`);
}

// Request yang ditolak karena rate limit tidak memotong kuota, dan orang di channel diberi
// tahu supaya perintah yang hilang tidak terasa seperti bot rusak.
async function transcribeCounted(session, pcm, seconds) {
  try {
    const { text } = await stt.transcribe(toWav(pcm), { apiKey: session.apiKey });
    recordUsage(seconds);
    return text;
  } catch (error) {
    if (error.status !== 429) {
      recordUsage(seconds);
      throw error;
    }
    logger.warn('STT kena rate limit');
    if (Date.now() - (session.rateNoticeAt ?? 0) >= RATE_NOTICE_COOLDOWN_MS) {
      session.rateNoticeAt = Date.now();
      await trySay(session.channel, '⏳ Layanan transkrip lagi kena batas. Ulangi perintahnya sebentar lagi ya.');
    }
    return '';
  }
}

async function execute(session, userId, text, command) {
  const member = session.guild.members.cache.get(userId);
  logger.info(`Perintah suara user ${userId}: "${normalize(text)}" -> ${command.intent}`);

  if (command.intent === 'unknown') {
    if (Date.now() - (session.unknownAt.get(userId) ?? 0) < UNKNOWN_COOLDOWN_MS) return;
    session.unknownAt.set(userId, Date.now());
  } else {
    armIdleTimer(session);
  }

  let reply;
  try {
    reply = await runIntent(command, { member, channel: session.channel });
  } catch (error) {
    if (error instanceof UserError) reply = error.message;
    else {
      logger.error(`Perintah suara "${command.intent}" gagal`, error);
      reply = 'Waduh, ada yang error nih.';
    }
  }
  const heard = safeText(normalize(text).slice(0, 100));
  await trySay(session.channel, `🎤 **${safeText(member.displayName)}**: "*${heard}*" → ${reply}`);
}

// Dipanggil dari event voiceStateUpdate.
function handleVoiceState(oldState, newState) {
  const session = sessions.get(newState.guild.id);
  if (!session || oldState.channelId === newState.channelId) return;

  if (newState.id === newState.client.user.id) {
    // Dipindah atau diputus: orang di channel baru belum diberi tahu, jadi matikan.
    if (newState.channelId !== session.channel.id) stop(newState.guild.id, 'Aku keluar dari voice channel ini.');
  } else if (newState.channelId === session.channel.id && !newState.member?.user.bot && !session.notified.has(newState.id)) {
    // Keluar-masuk berulang tidak boleh membanjiri chat.
    session.notified.add(newState.id);
    trySay(
      session.channel,
      '🔴 Info: Zare sedang mendengarkan di channel ini (ucapan ditranskrip oleh Groq). Nggak mau? `/dengar abaikan-aku`.',
    );
  }
}

module.exports = { start, stop, isListening, handleVoiceState, processUtterance, sessions, DAILY_LIMIT_SECONDS };
