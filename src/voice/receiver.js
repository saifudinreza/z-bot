// Menerima audio dari voice channel dan memotongnya per ucapan. Semua hanya di memori.
//
// Library voice milik discord-player (discord-voip) tidak punya penerima audio. Jadi dipakai
// VoiceReceiver dari @discordjs/voice, disambungkan ke koneksi discord-voip (keduanya satu
// turunan kode). Ini bergantung pada detail internal: cek ulang kalau salah satunya di-upgrade.
const { VoiceReceiver, EndBehaviorType } = require('@discordjs/voice');
const { OpusEncoder } = require('mediaplex');
const logger = require('../lib/logger');
const { pcmSeconds } = require('./audio');

const SILENCE_MS = 800;
const MIN_SECONDS = 0.5;
const MAX_SECONDS = 8;

const receivers = new WeakMap();

// Harus dipanggil sedini mungkin: pemetaan SSRC -> user hanya dikirim Discord sekali,
// saat orang itu pertama bicara.
function attachReceiver(connection) {
  const existing = receivers.get(connection);
  if (existing) return existing;

  const receiver = new VoiceReceiver(connection);
  receivers.set(connection, receiver);
  // Tanpa listener, error jaringan voice jadi uncaughtException dan seluruh bot mati.
  connection.on('error', (error) => logger.warn('Error koneksi voice', error));

  let networking;
  let ws;
  let udp;
  const bind = (state) => {
    if (ws !== state?.ws) {
      ws?.off('packet', receiver.onWsPacket);
      ws = state?.ws;
      ws?.on('packet', receiver.onWsPacket);
    }
    if (udp !== state?.udp) {
      udp?.off('message', receiver.onUdpMessage);
      udp = state?.udp;
      udp?.on('message', receiver.onUdpMessage);
    }
    receiver.connectionData = state?.connectionData ?? {};
  };
  const onNetworkingState = (_old, state) => bind(state);
  const sync = () => {
    const next = connection.state.networking;
    if (next !== networking) {
      networking?.off('stateChange', onNetworkingState);
      next?.on('stateChange', onNetworkingState);
      networking = next;
    }
    bind(next?.state);
  };
  connection.on('stateChange', sync);
  sync();

  return receiver;
}

// Satu ucapan: dari mulai bicara sampai hening SILENCE_MS.
function capture(receiver, userId, onUtterance) {
  const stream = receiver.subscribe(userId, {
    end: { behavior: EndBehaviorType.AfterSilence, duration: SILENCE_MS },
  });
  const decoder = new OpusEncoder(48000, 2);
  let chunks = [];
  let bytes = 0;
  let failed = false;

  stream.on('data', (packet) => {
    // Kepanjangan: audionya dibuang, tapi tetap berlangganan sampai orangnya diam supaya
    // ekor kalimat panjang tidak dianggap ucapan baru.
    if (failed || pcmSeconds(bytes) > MAX_SECONDS) return;
    try {
      const pcm = decoder.decode(packet);
      chunks.push(pcm);
      bytes += pcm.length;
    } catch (error) {
      logger.debug(`Paket audio user ${userId} gagal di-decode: ${error.message}`);
    }
    if (pcmSeconds(bytes) > MAX_SECONDS) chunks = [];
  });
  stream.on('error', (error) => {
    failed = true;
    logger.warn(`Stream audio user ${userId} error`, error);
  });
  stream.on('close', () => {
    const seconds = pcmSeconds(bytes);
    const valid = !failed && !stream.cancelled && seconds >= MIN_SECONDS && seconds <= MAX_SECONDS;
    const pcm = valid ? Buffer.concat(chunks) : null;
    chunks = [];
    if (pcm) onUtterance({ userId, pcm, seconds });
  });
}

// Mulai memotong ucapan. Mengembalikan fungsi untuk berhenti.
function listen(receiver, { shouldCapture, onUtterance }) {
  const onStart = (userId) => {
    // Satu user satu potongan pada satu waktu.
    if (receiver.subscriptions.has(userId) || !shouldCapture(userId)) return;
    capture(receiver, userId, onUtterance);
  };
  receiver.speaking.on('start', onStart);

  return () => {
    receiver.speaking.off('start', onStart);
    for (const stream of receiver.subscriptions.values()) {
      stream.cancelled = true;
      stream.destroy();
    }
  };
}

module.exports = { attachReceiver, listen, MIN_SECONDS, MAX_SECONDS };
