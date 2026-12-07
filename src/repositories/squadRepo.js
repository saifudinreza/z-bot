// Squad bersifat per pemilik: semua pencarian selalu dibatasi guild + owner.
const db = require('../lib/db');

const insertSquad = db.prepare('INSERT INTO squads (guild_id, owner_id, name, created_at) VALUES (?, ?, ?, ?)');
const insertMember = db.prepare('INSERT OR IGNORE INTO squad_members (squad_id, user_id) VALUES (?, ?)');
const deleteMembers = db.prepare('DELETE FROM squad_members WHERE squad_id = ?');
const deleteSquad = db.prepare('DELETE FROM squads WHERE id = ?');
const selectName = db.prepare('SELECT name FROM squads WHERE id = ?');
const selectByName = db.prepare('SELECT * FROM squads WHERE guild_id = ? AND owner_id = ? AND name = ?');
const selectByOwner = db.prepare('SELECT * FROM squads WHERE guild_id = ? AND owner_id = ? ORDER BY name');
const selectMembers = db.prepare('SELECT user_id FROM squad_members WHERE squad_id = ? ORDER BY rowid');
// instr, bukan LIKE: karakter % dan _ dari user tidak jadi wildcard.
const searchByName = db.prepare(`
  SELECT name FROM squads
  WHERE guild_id = ? AND owner_id = ? AND instr(lower(name), lower(?)) > 0
  ORDER BY name LIMIT 25
`);

const listMembers = (squadId) => selectMembers.all(squadId).map((row) => row.user_id);
const withMembers = (squad) => squad && { ...squad, members: listMembers(squad.id) };

const setMembers = db.transaction((squadId, userIds) => {
  deleteMembers.run(squadId);
  for (const userId of userIds) insertMember.run(squadId, userId);
});

const create = db.transaction((guildId, ownerId, name, userIds) => {
  const id = Number(insertSquad.run(guildId, ownerId, name, Date.now()).lastInsertRowid);
  setMembers(id, userIds);
  return id;
});

module.exports = {
  create,
  setMembers,
  listMembers,
  getName: (squadId) => selectName.get(squadId)?.name ?? '-',
  findByName: (guildId, ownerId, name) => withMembers(selectByName.get(guildId, ownerId, name)),
  listByOwner: (guildId, ownerId) => selectByOwner.all(guildId, ownerId).map(withMembers),
  delete: (squadId) => {
    deleteSquad.run(squadId);
  },
  searchNames: (guildId, ownerId, query) => searchByName.all(guildId, ownerId, query).map((row) => row.name),
};
