// Uji perintah suara tanpa Discord dan tanpa Groq: parser, audio, penerima, STT, dan sesi.
process.env.DB_PATH = ':memory:';
process.env.DISCORD_TOKEN ||= 'test';
process.env.CLIENT_ID ||= '1';
process.env.GUILD_ID ||= '1';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { EventEmitter, once } = require('node:events');
const { OpusEncoder } = require('mediaplex');
const { parseIntent, parseNumber } = require('../src/voice/intentParser');
const { toWav, pcmSeconds } = require('../src/voice/audio');
const { attachReceiver, listen } = require('../src/voice/receiver');
const stt = require('../src/voice/stt');
const session = require('../src/voice/session');
const voiceRepo = require('../src/repositories/voiceRepo');

const play = (query) => ['play', { query }];
const only = (intent) => [intent, {}];
const volume = (args) => ['volume', args];

const EXAMPLES = [
  ['Zare, putar Tulus Hati-Hati di Jalan.', play('tulus hati-hati di jalan')],
  ['zare puter lagu sheila on 7 dan', play('sheila on 7 dan')],
  ['Zare play coldplay yellow', play('coldplay yellow')],
  ['zare tolong putar lagu bernadya dong', play('bernadya')],
  ['zare putar jangan bilang ya', play('jangan bilang ya')],
  ['Sare, skip.', only('skip')],
  ['jare lewati', only('skip')],
  ['zara lagu berikutnya', only('skip')],
  ['zarre next', only('skip')],
  ['Zare, skip lagu ini dong', only('skip')],
  ['zare ganti lagu', only('skip')],
  ['zare jeda', only('pause')],
  ['zare pause', only('pause')],
  ['zare stop dulu', only('pause')],
  ['zare pause dulu ya', only('pause')],
  ['zare lanjut', only('resume')],
  ['zare lanjutkan', only('resume')],
  ['zare resume', only('resume')],
  ['zare stop', only('stop')],
  ['zare berhenti', only('stop')],
  ['zare matikan musik', only('stop')],
  ['zare matiin lagunya dong', only('stop')],
  ['zare volume 50', volume({ value: 50 })],
  ['zare volume lima puluh', volume({ value: 50 })],
  ['zare volume 30%', volume({ value: 30 })],
  ['zare volume jadi dua puluh lima persen', volume({ value: 25 })],
  ['zare volume seratus', volume({ value: 100 })],
  ['zare kecilin', volume({ delta: -10 })],
  ['zare gedein volumenya', volume({ delta: 10 })],
  ['zare volume turun', volume({ delta: -10 })],
  ['zare ajak squad malam', ['ajak', { squad: 'malam' }]],
  ['Zare, ajakin skuad Rank Malam!', ['ajak', { squad: 'rank malam' }]],
  ['zare beliin cilok', only('unknown')],
  ['zare kick budi', only('unknown')],
  ['zare ban si andi', only('unknown')],
  ['zare volume 200', only('unknown')],
  ['zare jangan skip', only('unknown')],
  ['zare', only('unknown')],
  ['skip lagunya', null],
  ['eh zare skip', null],
  ['zarenya mana', null],
  ['', null],
];

test('parser mengenali semua contoh', () => {
  assert.ok(EXAMPLES.length >= 30);
  for (const [text, expected] of EXAMPLES) {
    const result = parseIntent(text);
    assert.deepEqual(result, expected && { intent: expected[0], args: expected[1] }, text);
  }
});

test('angka kata hanya 0-100', () => {
  assert.equal(parseNumber('nol'), 0);
  assert.equal(parseNumber('sebelas'), 11);
  assert.equal(parseNumber('tujuh belas'), 17);
  assert.equal(parseNumber('sembilan puluh sembilan'), 99);
  assert.equal(parseNumber('satu puluh'), null);
  assert.equal(parseNumber('seratus satu'), null);
});

test('PCM 48 kHz stereo menjadi WAV 16 kHz mono', () => {
  const pcm = Buffer.alloc(192000);
  for (let i = 0; i < pcm.length; i += 2) pcm.writeInt16LE(1000, i);
  const wav = toWav(pcm);
  assert.equal(pcmSeconds(pcm.length), 1);
  assert.equal(wav.length, 44 + 32000);
  assert.equal(wav.readUInt32LE(24), 16000);
  assert.equal(wav.readInt16LE(44), 1000);
});

// Koneksi tiruan dengan bentuk state yang sama seperti discord-voip.
function fakeConnection() {
  const secretKey = crypto.randomBytes(32);
  const networkingState = {
    code: 4,
    ws: new EventEmitter(),
    udp: new EventEmitter(),
    connectionData: { encryptionMode: 'aead_aes256_gcm_rtpsize', nonceBuffer: Buffer.alloc(12), secretKey },
  };
  const networking = Object.assign(new EventEmitter(), { state: networkingState });
  const connection = Object.assign(new EventEmitter(), { state: { status: 'ready', networking } });

  const encoder = new OpusEncoder(48000, 2);
  let counter = 0;
  // Satu paket RTP berisi 20 ms audio, dienkripsi seperti kiriman Discord.
  const sendFrame = (ssrc) => {
    counter += 1;
    const header = Buffer.alloc(12);
    header[0] = 0x80;
    header[1] = 0x78;
    header.writeUInt16BE(counter, 2);
    header.writeUInt32BE(ssrc, 8);
    const nonce = Buffer.alloc(12);
    nonce.writeUInt32BE(counter, 0);
    const cipher = crypto.createCipheriv('aes-256-gcm', secretKey, nonce);
    cipher.setAAD(header);
    const body = Buffer.concat([cipher.update(encoder.encode(Buffer.alloc(3840, 1))), cipher.final()]);
    networkingState.udp.emit('message', Buffer.concat([header, body, cipher.getAuthTag(), nonce.subarray(0, 4)]));
  };
  return { connection, networkingState, sendFrame };
}

async function utter({ sendFrame }, receiver, frames) {
  sendFrame(1234);
  const stream = receiver.subscriptions.get('42');
  for (let i = 1; i < frames; i += 1) sendFrame(1234);
  await once(stream, 'close');
}

test('penerima memotong ucapan: batas minimal dan maksimal berlaku', async () => {
  const fake = fakeConnection();
  const receiver = attachReceiver(fake.connection);
  assert.equal(attachReceiver(fake.connection), receiver);
  fake.networkingState.ws.emit('packet', { op: 5, d: { user_id: '42', ssrc: 1234 } });

  const utterances = [];
  const stopListening = listen(receiver, { shouldCapture: () => true, onUtterance: (u) => utterances.push(u) });

  await utter(fake, receiver, 50); // 1 detik
  await utter(fake, receiver, 10); // 0,2 detik: dibuang
  await utter(fake, receiver, 450); // 9 detik: dibuang
  stopListening();

  assert.equal(utterances.length, 1);
  assert.equal(utterances[0].userId, '42');
  assert.equal(utterances[0].seconds, 1);
});

test('penerima tidak mengambil audio user yang ditolak atau setelah berhenti', () => {
  const fake = fakeConnection();
  const receiver = attachReceiver(fake.connection);
  fake.networkingState.ws.emit('packet', { op: 5, d: { user_id: '42', ssrc: 1234 } });
  const stopListening = listen(receiver, { shouldCapture: () => false, onUtterance: () => assert.fail() });
  fake.sendFrame(1234);
  assert.equal(receiver.subscriptions.size, 0);
  stopListening();
});

test('STT mengirim bahasa Indonesia, membuang potongan hening, dan melempar kalau gagal', async () => {
  const reply = (body, ok = true) => async (url, options) => {
    assert.equal(options.body.get('language'), 'id');
    assert.ok(options.signal);
    return { ok, status: ok ? 200 : 429, json: async () => body };
  };
  const run = (fetchImpl) => stt.transcribe(Buffer.alloc(44), { apiKey: 'k', fetchImpl });

  assert.deepEqual(await run(reply({ text: ' Zare skip ', segments: [{ no_speech_prob: 0.1 }] })), { text: 'Zare skip' });
  assert.deepEqual(await run(reply({ text: 'Zare skip', segments: [{ no_speech_prob: 0.9 }] })), { text: '' });
  await assert.rejects(run(reply({}, false)), /429/);
});

// Guild tiruan. voiceAdapterCreator membuat joinVoiceChannel asli jalan tanpa Discord.
function fakeGuild(guildId) {
  const sent = [];
  const payloads = [];
  const guild = {
    id: guildId,
    members: { cache: new Map() },
    voiceAdapterCreator: () => ({ sendPayload: (p) => payloads.push(p) > 0, destroy() {} }),
  };
  const channel = {
    id: 'voice1',
    guild,
    client: { user: { id: 'bot' } },
    send: async ({ content }) => sent.push(content),
  };
  guild.members.cache.set('42', { id: '42', displayName: 'Reza', user: { bot: false }, voice: { channelId: 'voice1' } });
  return { guild, channel, sent, payloads };
}

const utterance = { userId: '42', pcm: Buffer.alloc(192000), seconds: 1 };

test('sesi: diumumkan, tidak tuli, hanya ucapan "Zare" yang diproses, bisa dimatikan', async (t) => {
  const { guild, channel, sent, payloads } = fakeGuild('g1');
  await session.start({ channel, apiKey: 'k' });
  t.after(() => session.stop('g1'));
  assert.match(sent[0], /sedang mendengarkan/);
  assert.equal(payloads.at(-1).d.self_deaf, false);
  await assert.rejects(session.start({ channel, apiKey: 'k' }), /udah mendengarkan/);

  const heard = t.mock.method(stt, 'transcribe', async () => ({ text: 'ngobrol biasa aja' }));
  const current = session.sessions.get('g1');
  await session.processUtterance(current, utterance);
  assert.equal(sent.length, 1);

  heard.mock.mockImplementation(async () => ({ text: 'Zare, beliin cilok' }));
  await session.processUtterance(current, utterance);
  await session.processUtterance(current, utterance);
  assert.equal(sent.length, 2, '"Nggak ngerti" tidak diulang dalam 30 detik');
  assert.match(sent[1], /Nggak ngerti/);

  voiceRepo.setIgnored('42', true);
  const before = heard.mock.callCount();
  await session.processUtterance(current, utterance);
  assert.equal(heard.mock.callCount(), before, 'audio yang diabaikan tidak dikirim ke STT');
  voiceRepo.setIgnored('42', false);

  assert.equal(session.stop(guild.id), true);
  assert.match(sent.at(-1), /berhenti mendengarkan/);
  await session.processUtterance(current, utterance);
  assert.equal(heard.mock.callCount(), before);
});

test('sesi: batal kalau pengumuman gagal, dan mati kalau Zare diputus', async () => {
  const broken = fakeGuild('g2');
  broken.channel.send = async () => {
    throw new Error('no permission');
  };
  await assert.rejects(session.start({ channel: broken.channel, apiKey: 'k' }), /nggak jadi mendengarkan/);
  assert.equal(session.isListening('g2'), false);
  assert.equal(broken.payloads.length, 0);

  const { guild, channel } = fakeGuild('g3');
  await session.start({ channel, apiKey: 'k' });
  const client = { user: { id: 'bot' } };
  session.handleVoiceState({ channelId: 'voice1' }, { id: 'bot', channelId: null, guild, client });
  assert.equal(session.isListening('g3'), false);
});

test('sesi: kuota harian habis mematikan mode dengar', async (t) => {
  const { channel, sent } = fakeGuild('g4');
  await session.start({ channel, apiKey: 'k' });
  t.mock.method(stt, 'transcribe', async () => assert.fail('tidak boleh dikirim'));
  const day = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Jakarta' }).format(new Date());
  voiceRepo.addUsage(day, session.DAILY_LIMIT_SECONDS);

  await session.processUtterance(session.sessions.get('g4'), utterance);
  assert.equal(session.isListening('g4'), false);
  assert.match(sent.at(-1), /Kuota suara hari ini habis/);
  await assert.rejects(session.start({ channel, apiKey: 'k' }), /Kuota/);
});

test('error koneksi voice tidak menjatuhkan bot', () => {
  const { connection } = fakeConnection();
  attachReceiver(connection);
  assert.doesNotThrow(() => connection.emit('error', new Error('jaringan putus')));
});

test('sesi: rate limit diberitahukan sekali dan tidak memotong kuota', async (t) => {
  const { channel, sent } = fakeGuild('g5');
  voiceRepo.getUsage = () => ({ seconds: 0, requests: 0 });
  const added = t.mock.method(voiceRepo, 'addUsage', () => {});
  await session.start({ channel, apiKey: 'k' });
  t.after(() => session.stop('g5'));
  t.mock.method(stt, 'transcribe', async () => {
    throw Object.assign(new Error('429'), { status: 429 });
  });

  await session.processUtterance(session.sessions.get('g5'), utterance);
  await session.processUtterance(session.sessions.get('g5'), utterance);
  assert.equal(sent.filter((s) => /kena batas/.test(s)).length, 1);
  assert.equal(added.mock.callCount(), 0);
});

test('sesi: perintah dijalankan sesuai urutan ucapan, pemberitahuan gabung sekali', async (t) => {
  const { guild, channel, sent } = fakeGuild('g6');
  await session.start({ channel, apiKey: 'k' });
  t.after(() => session.stop('g6'));

  const replies = [];
  t.mock.method(stt, 'transcribe', () => new Promise((resolve) => replies.push(resolve)));
  const current = session.sessions.get('g6');
  const first = session.processUtterance(current, utterance);
  const second = session.processUtterance(current, utterance);
  replies[1]({ text: 'zare lanjut' });
  replies[0]({ text: 'zare jeda' });
  await Promise.all([first, second]);
  const heard = sent.filter((s) => s.startsWith('🎤'));
  assert.match(heard[0], /zare jeda/);
  assert.match(heard[1], /zare lanjut/);

  const client = { user: { id: 'bot' } };
  const join = () =>
    session.handleVoiceState({ channelId: null }, { id: '7', channelId: 'voice1', guild, client, member: { user: { bot: false } } });
  join();
  join();
  assert.equal(sent.filter((s) => s.startsWith('🔴 Info')).length, 1);
});
