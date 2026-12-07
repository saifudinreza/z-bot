const db = require('../lib/db');

const select = db.prepare('SELECT dm_enabled FROM dm_settings WHERE user_id = ?');
const upsert = db.prepare(`
  INSERT INTO dm_settings (user_id, dm_enabled, updated_at) VALUES (?, ?, ?)
  ON CONFLICT (user_id) DO UPDATE SET dm_enabled = excluded.dm_enabled, updated_at = excluded.updated_at
`);

module.exports = {
  // Tidak ada baris berarti DM aktif.
  isDmEnabled: (userId) => select.get(userId)?.dm_enabled !== 0,
  setDmEnabled: (userId, enabled) => {
    upsert.run(userId, enabled ? 1 : 0, Date.now());
  },
};
