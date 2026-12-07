const db = require('../lib/db');

const insertInvite = db.prepare(`
  INSERT INTO invites (guild_id, channel_id, inviter_id, mode, time_text, message, created_at, expires_at)
  VALUES (@guildId, @channelId, @inviterId, @mode, @timeText, @message, @createdAt, @expiresAt)
`);
const insertTarget = db.prepare('INSERT INTO invite_targets (invite_id, user_id, status) VALUES (?, ?, ?)');
const selectInvite = db.prepare('SELECT * FROM invites WHERE id = ?');
const selectTarget = db.prepare('SELECT * FROM invite_targets WHERE invite_id = ? AND user_id = ?');
const selectTargets = db.prepare('SELECT * FROM invite_targets WHERE invite_id = ? ORDER BY rowid');
// Baris 'cooldown' tidak dihitung, supaya mencoba lagi tidak memperpanjang cooldown.
const selectLastInvited = db.prepare(`
  SELECT MAX(i.created_at) AS at FROM invite_targets t
  JOIN invites i ON i.id = t.invite_id
  WHERE t.user_id = ? AND t.status != 'cooldown'
`);
const countByInviter = db.prepare(`
  SELECT COUNT(*) AS total FROM invite_targets t
  JOIN invites i ON i.id = t.invite_id
  WHERE i.inviter_id = ? AND i.created_at > ? AND t.status != 'cooldown'
`);
// Ajakan yang rekapnya belum pernah terkirim (bot mati di tengah pengiriman).
const selectWithoutRecap = db.prepare('SELECT id FROM invites WHERE recap_message_id IS NULL AND expires_at > ?');
const closeUnsent = db.prepare(`
  UPDATE invite_targets SET status = 'dm_closed'
  WHERE invite_id = ? AND status = 'pending' AND dm_message_id IS NULL
`);
const updateStatus = db.prepare(`
  UPDATE invite_targets SET status = @status, dm_message_id = COALESCE(@dmMessageId, dm_message_id)
  WHERE invite_id = @inviteId AND user_id = @userId
`);
const updateAnswer = db.prepare(`
  UPDATE invite_targets SET status = @status, responded_at = @now, remind_at = @remindAt
  WHERE invite_id = @inviteId AND user_id = @userId
`);
const selectDue = db.prepare(`
  SELECT t.invite_id, t.user_id, i.inviter_id, i.guild_id, i.mode, i.time_text
  FROM invite_targets t
  JOIN invites i ON i.id = t.invite_id
  WHERE t.status = 'nanti' AND t.reminded = 0 AND t.remind_at <= @now AND i.expires_at > @now
`);
const claim = db.prepare(`
  UPDATE invite_targets SET reminded = 1
  WHERE invite_id = @inviteId AND user_id = @userId AND status = 'nanti' AND reminded = 0 AND remind_at <= @now
`);
const updateRecap = db.prepare('UPDATE invites SET recap_message_id = ? WHERE id = ?');

const lastInvitedAt = (userId) => selectLastInvited.get(userId).at;

// Cek kuota pengajak, cek cooldown, dan catat SEMUA target dalam satu transaksi, sebelum DM pertama.
// Dua /ajak bersamaan tidak bisa sama-sama lolos, dan restart di tengah pengiriman tidak menghilangkan target.
// Mengembalikan null kalau kuota pengajak habis.
const createInvite = db.transaction((invite, targets, { cooldownMs, quota }) => {
  const now = invite.createdAt;
  const entries = targets.map(({ userId, status }) => {
    const last = lastInvitedAt(userId);
    return { userId, status: last !== null && now - last < cooldownMs ? 'cooldown' : status };
  });
  const fresh = entries.filter((entry) => entry.status !== 'cooldown').length;
  if (countByInviter.get(invite.inviterId, now - cooldownMs).total + fresh > quota) return null;

  const inviteId = Number(insertInvite.run(invite).lastInsertRowid);
  for (const { userId, status } of entries) insertTarget.run(inviteId, userId, status);
  return { inviteId, entries };
});

module.exports = {
  createInvite,
  getIdsWithoutRecap: (now) => selectWithoutRecap.all(now).map((row) => row.id),
  closeUnsentTargets: (inviteId) => {
    closeUnsent.run(inviteId);
  },
  lastInvitedAt,
  getInvite: (inviteId) => selectInvite.get(inviteId),
  getTarget: (inviteId, userId) => selectTarget.get(inviteId, userId),
  getTargets: (inviteId) => selectTargets.all(inviteId),
  updateTargetStatus: (inviteId, userId, status, dmMessageId = null) => {
    updateStatus.run({ inviteId, userId, status, dmMessageId });
  },
  saveAnswer: (inviteId, userId, status, { now, remindAt = null }) => {
    updateAnswer.run({ inviteId, userId, status, now, remindAt });
  },
  getDueReminders: (now) => selectDue.all({ now }),
  // true hanya untuk pemanggil pertama, jadi pengingat tidak terkirim dua kali.
  markReminded: (inviteId, userId, now) => claim.run({ inviteId, userId, now }).changes === 1,
  setRecapMessageId: (inviteId, messageId) => {
    updateRecap.run(messageId, inviteId);
  },
};
