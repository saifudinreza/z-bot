// Pengaturan per server, supaya fitur baru tidak perlu variabel .env baru.
const db = require('../lib/db');

// Nama kolom masuk ke SQL, jadi hanya yang terdaftar di sini yang boleh.
const COLUMNS = ['welcome_channel_id', 'welcome_message', 'auto_role_id', 'schedule_channel_id', 'log_channel_id'];

const select = db.prepare('SELECT * FROM guild_settings WHERE guild_id = ?');
const ensure = db.prepare('INSERT OR IGNORE INTO guild_settings (guild_id, updated_at) VALUES (?, ?)');

const set = db.transaction((guildId, values) => {
  const now = Date.now();
  ensure.run(guildId, now);
  for (const [column, value] of Object.entries(values)) {
    if (!COLUMNS.includes(column)) throw new Error(`Kolom pengaturan tidak dikenal: ${column}`);
    db.prepare(`UPDATE guild_settings SET ${column} = ?, updated_at = ? WHERE guild_id = ?`).run(value, now, guildId);
  }
});

module.exports = {
  set,
  // Objek kosong kalau server belum pernah diatur.
  get: (guildId) => select.get(guildId) ?? {},
};
