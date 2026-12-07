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

  db.prepare('INSERT INTO dm_settings (user_id, dm_enabled, updated_at) VALUES (?, 0, 0)').run('1');
  // 18.00 UTC = 01.00 WIB hari berikutnya.
  for (let day = 1; day <= 9; day += 1) {
    await backupIfMissing({ dir, now: new Date(Date.UTC(2026, 0, day, 18)) });
  }
  await backupIfMissing({ dir, now: new Date(Date.UTC(2026, 0, 9, 20)) });

  const expected = [4, 5, 6, 7, 8, 9, 10].map((day) => `zare-2026-01-${String(day).padStart(2, '0')}.db`);
  assert.deepEqual(fs.readdirSync(dir).filter((name) => name.endsWith('.db')).sort(), expected);
  assert.ok(fs.existsSync(path.join(dir, 'catatan.txt')));

  const copy = new Database(path.join(dir, expected.at(-1)));
  assert.equal(copy.pragma('integrity_check', { simple: true }), 'ok');
  assert.equal(copy.prepare('SELECT COUNT(*) AS n FROM dm_settings').get().n, 1);
  copy.close();
});
