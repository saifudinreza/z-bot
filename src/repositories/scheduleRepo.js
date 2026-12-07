const db = require('../lib/db');

const insert = db.prepare(`
  INSERT INTO schedules (guild_id, channel_id, creator_id, days, time, mode, squad_id, message, last_run_date)
  VALUES (@guildId, @channelId, @creatorId, @days, @time, @mode, @squadId, @message, @lastRunDate)
`);
const selectActive = db.prepare('SELECT * FROM schedules WHERE active = 1');
const selectByGuild = db.prepare('SELECT * FROM schedules WHERE guild_id = ? AND active = 1 ORDER BY id');
const selectOne = db.prepare('SELECT * FROM schedules WHERE id = ? AND guild_id = ? AND active = 1');
const countByCreator = db.prepare(
  'SELECT COUNT(*) AS total FROM schedules WHERE guild_id = ? AND creator_id = ? AND active = 1',
);
const remove = db.prepare('DELETE FROM schedules WHERE id = ?');
const deactivate = db.prepare('UPDATE schedules SET active = 0 WHERE id = ?');
const claim = db.prepare(`
  UPDATE schedules SET last_run_date = @date
  WHERE id = @id AND active = 1 AND (last_run_date IS NULL OR last_run_date != @date)
`);

// Cek batas dan insert dalam satu transaksi. null kalau batasnya sudah penuh.
const create = db.transaction((data, limit) => {
  if (countByCreator.get(data.guildId, data.creatorId).total >= limit) return null;
  return Number(insert.run(data).lastInsertRowid);
});

module.exports = {
  create,
  listActive: () => selectActive.all(),
  listByGuild: (guildId) => selectByGuild.all(guildId),
  get: (id, guildId) => selectOne.get(id, guildId),
  delete: (id) => {
    remove.run(id);
  },
  deactivate: (id) => {
    deactivate.run(id);
  },
  // true hanya untuk pemanggil pertama di tanggal itu.
  claimRun: (id, date) => claim.run({ id, date }).changes === 1,
};
