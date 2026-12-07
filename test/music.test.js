const test = require('node:test');
const assert = require('node:assert');
const { EventEmitter } = require('node:events');
const { QueueRepeatMode } = require('discord-player');
const { registerEvents } = require('../src/music/player');
const { parseQuery } = require('../src/services/musicService');
const { cleanText } = require('../src/music/ui');

test('link hanya diterima dari SoundCloud, www dan m dinormalkan', () => {
  assert.strictEqual(parseQuery('http://www.soundcloud.com/a/b').query, 'https://soundcloud.com/a/b');
  assert.strictEqual(parseQuery('m.soundcloud.com/a/b').query, 'https://soundcloud.com/a/b');
  assert.strictEqual(parseQuery('faded').searchEngine, 'soundcloudSearch');
  for (const bad of ['https://example.com/a.mp3', 'https://soundcloud.com.evil.test/a', 'https://soundcloud.com@evil.test/a']) {
    assert.throws(() => parseQuery(bad), /SoundCloud/);
  }
});

test('judul tidak bisa jadi heading atau masked link', () => {
  assert.ok(cleanText('# besar').startsWith('\\#'));
  assert.ok(!cleanText('[klik](https://evil.test)').includes(']('));
});

function setup(size) {
  const events = new EventEmitter();
  registerEvents(events);
  const sent = [];
  const queue = {
    guild: { id: `g${Math.random()}` },
    size,
    repeatMode: QueueRepeatMode.TRACK,
    setRepeatMode(mode) { this.repeatMode = mode; },
    metadata: { resumeLoop: null, channel: { send: async (m) => (sent.push(m), { edit: async () => {} }) } },
    currentTrack: null,
    deleted: false,
    delete() { this.deleted = true; },
  };
  return { events, queue, sent };
}
const track = { id: 't1', title: 'Lagu', author: 'Artis', url: 'https://soundcloud.com/a/b', duration: '1:00' };
const tick = () => new Promise((resolve) => setImmediate(resolve));

test('loop lagu tidak mengirim ulang pesan Now playing', async () => {
  const { events, queue, sent } = setup(0);
  events.emit('playerStart', queue, track);
  events.emit('playerStart', queue, track);
  await tick();
  assert.strictEqual(sent.length, 1);
});

test('lagu rusak: loop dimatikan, dikembalikan kalau masih ada lagu berikutnya', () => {
  const next = setup(1);
  next.events.emit('error', next.queue, { resource: { metadata: track } });
  assert.strictEqual(next.queue.repeatMode, QueueRepeatMode.OFF);
  next.events.emit('playerStart', next.queue, { ...track, id: 't2' });
  assert.strictEqual(next.queue.repeatMode, QueueRepeatMode.TRACK);

  const last = setup(0);
  last.events.emit('playerError', last.queue, new Error('x'), track);
  assert.strictEqual(last.queue.repeatMode, QueueRepeatMode.OFF);
  assert.strictEqual(last.queue.metadata.resumeLoop, null);
});

test('antrean habis: keluar setelah 3 menit, batal kalau ada lagu baru', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const idle = setup(0);
  idle.events.emit('emptyQueue', idle.queue);
  t.mock.timers.tick(179_999);
  assert.strictEqual(idle.queue.deleted, false);
  t.mock.timers.tick(1);
  assert.strictEqual(idle.queue.deleted, true);

  const busy = setup(0);
  busy.events.emit('emptyQueue', busy.queue);
  busy.events.emit('audioTrackAdd', busy.queue);
  t.mock.timers.tick(600_000);
  assert.strictEqual(busy.queue.deleted, false);
});
