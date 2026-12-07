// Statistik mabar, dihitung langsung dari data ajakan dan lobby.
// "Ikut mabar" = jawab Gas + ikut lobby. Lobby yang isinya cuma satu orang tidak dihitung,
// supaya membuka lobby kosong (termasuk lobby otomatis dari jadwal) tidak menaikkan peringkat.
const db = require('../lib/db');

const GAS = `
  SELECT t.user_id FROM invite_targets t
  JOIN invites i ON i.id = t.invite_id
  WHERE i.guild_id = @guildId AND t.status = 'gas' AND t.responded_at >= @since
`;
const LOBBY = `
  SELECT m.user_id FROM lobby_members m
  JOIN lobbies l ON l.id = m.lobby_id
  WHERE l.guild_id = @guildId AND m.joined_at >= @since
    AND (SELECT COUNT(*) FROM lobby_members x WHERE x.lobby_id = l.id) >= 2
`;

const selectTop = db.prepare(`
  SELECT user_id, COUNT(*) AS total FROM (${GAS} UNION ALL ${LOBBY})
  GROUP BY user_id ORDER BY total DESC, user_id LIMIT 10
`);
// Cooldown dan DM tertutup/off tidak dapat tombol jawab, jadi tidak dihitung.
const countInvited = db.prepare(`
  SELECT COUNT(*) AS total FROM invite_targets t
  JOIN invites i ON i.id = t.invite_id
  WHERE i.guild_id = @guildId AND t.user_id = @userId AND t.status NOT IN ('cooldown', 'dm_off', 'dm_closed')
`);
const countGas = db.prepare(`SELECT COUNT(*) AS total FROM (${GAS}) WHERE user_id = @userId`);
const countLobby = db.prepare(`SELECT COUNT(*) AS total FROM (${LOBBY}) WHERE user_id = @userId`);

module.exports = {
  top: (guildId, since) => selectTop.all({ guildId, since }),
  personal: (guildId, userId) => {
    const params = { guildId, userId, since: 0 };
    return {
      invited: countInvited.get(params).total,
      gas: countGas.get(params).total,
      lobbies: countLobby.get(params).total,
    };
  },
};
