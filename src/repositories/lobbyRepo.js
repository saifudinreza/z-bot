const db = require('../lib/db');

const LOBBY_TTL_MS = 6 * 60 * 60 * 1000;

const insertLobby = db.prepare(`
  INSERT INTO lobbies (guild_id, channel_id, host_id, mode, time_text, slots, created_at)
  VALUES (@guildId, @channelId, @hostId, @mode, @timeText, @slots, @now)
`);
const insertMember = db.prepare('INSERT INTO lobby_members (lobby_id, user_id, joined_at) VALUES (?, ?, ?)');
const deleteMember = db.prepare('DELETE FROM lobby_members WHERE lobby_id = ? AND user_id = ?');
const selectLobby = db.prepare('SELECT * FROM lobbies WHERE id = ?');
const selectMembers = db.prepare('SELECT user_id FROM lobby_members WHERE lobby_id = ? ORDER BY joined_at, rowid');
const deleteLobby = db.prepare('DELETE FROM lobbies WHERE id = ?');
const updateStatus = db.prepare('UPDATE lobbies SET status = ? WHERE id = ?');
const updateMessageId = db.prepare('UPDATE lobbies SET message_id = ? WHERE id = ?');
const updateNotified = db.prepare(`
  UPDATE lobbies SET notified_at = @now
  WHERE id = @id AND (notified_at IS NULL OR @now - notified_at >= @cooldownMs)
`);

const listMembers = (lobbyId) => selectMembers.all(lobbyId).map((row) => row.user_id);
const isClosed = (lobby, now = Date.now()) => lobby.status === 'closed' || now - lobby.created_at >= LOBBY_TTL_MS;

const create = db.transaction((data) => {
  const now = Date.now();
  const id = Number(insertLobby.run({ ...data, now }).lastInsertRowid);
  insertMember.run(id, data.hostId, now);
  return id;
});

// Cek slot dan insert dalam satu transaksi, jadi slot terakhir tidak bisa diisi dua orang.
const join = db.transaction((lobbyId, userId) => {
  const lobby = selectLobby.get(lobbyId);
  if (!lobby || isClosed(lobby)) return 'closed';
  const members = listMembers(lobbyId);
  if (members.includes(userId)) return 'already';
  if (members.length >= lobby.slots) return 'full';
  insertMember.run(lobbyId, userId, Date.now());
  if (members.length + 1 < lobby.slots) return 'joined';
  updateStatus.run('full', lobbyId);
  return 'filled';
});

const leave = db.transaction((lobbyId, userId) => {
  const lobby = selectLobby.get(lobbyId);
  if (!lobby || isClosed(lobby)) return 'closed';
  if (userId === lobby.host_id) return 'host';
  if (deleteMember.run(lobbyId, userId).changes === 0) return 'not_member';
  updateStatus.run('open', lobbyId);
  return 'left';
});

module.exports = {
  create,
  join,
  leave,
  listMembers,
  isClosed,
  get: (lobbyId) => selectLobby.get(lobbyId),
  delete: (lobbyId) => {
    deleteLobby.run(lobbyId);
  },
  setStatus: (lobbyId, status) => {
    updateStatus.run(status, lobbyId);
  },
  setMessageId: (lobbyId, messageId) => {
    updateMessageId.run(messageId, lobbyId);
  },
  // true kalau peserta boleh di-ping sekarang.
  claimFullNotice: (lobbyId, cooldownMs) => updateNotified.run({ id: lobbyId, now: Date.now(), cooldownMs }).changes === 1,
};
