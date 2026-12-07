// Uji shutdown dan backup database tanpa koneksi ke Discord.
process.env.DB_PATH = ':memory:';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const Database = require('better-sqlite3');
const db = require('../src/lib/db');
const { createShutdown } = require('../src/lib/shutdown');
const { backupIfMissing } = require('../src/services/backupScheduler');
const scheduler = require('../src/services/reminderScheduler');
const inviteRepo = require('../src/repositories/inviteRepo');
const { loadEvents, drainEvents } = require('../src/lib/loader');

test('shutdown: berurutan, sekali saja, langkah gagal tidak menghentikan sisanya', async () => {
  const calls = [];
  const shutdown = createShutdown(
    [
      async () => calls.push('a'),
      () => {
        throw new Error('sengaja');
      },
      () => calls.push('c'),
    ],
    { exit: () => {} },
  );

  await Promise.all([shutdown('SIGINT'), shutdown('SIGINT')]);
  assert.deepEqual(calls, ['a', 'c']);
  assert.equal(process.exitCode, 1);
  process.exitCode = 0;
});

test('shutdown: langkah yang menggantung dipaksa keluar', async () => {
  let release;
  const codes = [];
  const shutdown = createShutdown([() => new Promise((resolve) => (release = resolve))], {
    timeoutMs: 20,
    exit: (code) => codes.push(code),
  });

  const done = shutdown('SIGTERM');
  await new Promise((resolve) => setTimeout(resolve, 60));
  assert.deepEqual(codes, [1]);
  release();
  await done;
});

test('backup: satu per hari (WIB), 7 terakhir, bisa dibuka', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zare-backup-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(dir, 'catatan.txt'), 'bukan backup');
  fs.writeFileSync(path.join(dir, 'zare-2025-12-31.db.tmp'), 'sisa backup terputus');

  db.prepare('INSERT INTO dm_settings (user_id, dm_enabled, updated_at) VALUES (?, 0, 0)').run('1');
  // 18.00 UTC = 01.00 WIB hari berikutnya.
  for (let day = 1; day <= 9; day += 1) {
    await backupIfMissing({ dir, now: new Date(Date.UTC(2026, 0, day, 18)) });
  }
  await backupIfMissing({ dir, now: new Date(Date.UTC(2026, 0, 9, 20)) });

  const expected = [4, 5, 6, 7, 8, 9, 10].map((day) => `zare-2026-01-${String(day).padStart(2, '0')}.db`);
  assert.deepEqual(fs.readdirSync(dir).filter((name) => name.endsWith('.db')).sort(), expected);
  assert.ok(fs.existsSync(path.join(dir, 'catatan.txt')));
  assert.deepEqual(fs.readdirSync(dir).filter((name) => name.endsWith('.tmp')), []);

  const copy = new Database(path.join(dir, expected.at(-1)));
  assert.equal(copy.pragma('integrity_check', { simple: true }), 'ok');
  assert.equal(copy.prepare('SELECT COUNT(*) AS n FROM dm_settings').get().n, 1);
  copy.close();
});

test('shutdown menunggu pengingat yang sedang dikirim, sisanya tidak ditandai', async () => {
  const now = Date.now();
  const { inviteId } = inviteRepo.createInvite(
    {
      guildId: '1', channelId: '2', inviterId: '3', mode: 'Rank', timeText: '20.00',
      message: null, createdAt: now, expiresAt: now + 60_000,
    },
    [{ userId: '4', status: 'pending' }, { userId: '5', status: 'pending' }],
    { cooldownMs: 0, quota: 20 },
  );
  db.prepare("UPDATE invite_targets SET status = 'nanti', remind_at = 0 WHERE invite_id = ?").run(inviteId);

  let release;
  let started;
  const sending = new Promise((resolve) => (started = resolve));
  const sent = [];
  scheduler.start({
    guilds: { fetch: async () => ({ members: { fetch: async () => ({ displayName: 'Reza' }) } }) },
    users: {
      send: (userId) => {
        started();
        return new Promise((resolve) => (release = resolve)).then(() => sent.push(userId));
      },
    },
  });
  await sending;

  const stopped = scheduler.stop();
  release();
  await stopped;

  assert.equal(sent.length, 1);
  const reminded = db.prepare('SELECT SUM(reminded) AS n FROM invite_targets WHERE invite_id = ?').get(inviteId).n;
  assert.equal(reminded, 1);
});

test('shutdown menunggu handler yang masih jalan dan mengabaikan yang baru', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zare-events-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(
    path.join(dir, 'slow.js'),
    "module.exports = { name: 'x', execute: (log) => new Promise((r) => setTimeout(() => r(log.push('done')), 20)) };",
  );
  let listener;
  loadEvents({ on: (_name, fn) => (listener = fn) }, dir);

  const log = [];
  listener(log);
  const drained = drainEvents();
  listener(log);
  await drained;
  assert.deepEqual(log, ['done']);
});
