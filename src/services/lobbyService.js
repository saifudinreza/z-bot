// Tampilan lobby selalu dibangun ulang dari database, dipakai command dan tombol.
const { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder } = require('discord.js');
const lobbyRepo = require('../repositories/lobbyRepo');
const { mention } = require('../lib/text');
const { safeText } = require('../lib/replies');

function renderLobby(lobbyId) {
  const lobby = lobbyRepo.get(lobbyId);
  const members = lobbyRepo.listMembers(lobbyId);
  const closed = lobbyRepo.isClosed(lobby);

  const slots = Array.from({ length: lobby.slots }, (_, i) =>
    `${i + 1}. ${members[i] ? mention(members[i]) : '*kosong*'}`,
  );
  const embed = new EmbedBuilder()
    .setColor(closed ? 0x99aab5 : lobby.status === 'full' ? 0x57f287 : 0x8b5cf6)
    .setTitle(`🎮 Lobby ${lobby.mode}, ${safeText(lobby.time_text)}${closed ? ' (Ditutup)' : ''}`.slice(0, 256))
    .setDescription(
      [`Host: ${mention(lobby.host_id)}`, '', ...slots, '', `**${members.length}/${lobby.slots} slot**`].join('\n'),
    );

  const button = (action, label, style, disabled) =>
    new ButtonBuilder()
      .setCustomId(`lobby:${action}:${lobbyId}`)
      .setLabel(label)
      .setStyle(style)
      .setDisabled(disabled);

  const row = new ActionRowBuilder().addComponents(
    button('ikut', 'Ikut', ButtonStyle.Success, closed || members.length >= lobby.slots),
    button('keluar', 'Keluar', ButtonStyle.Secondary, closed),
    button('tutup', 'Tutup', ButtonStyle.Danger, closed),
  );

  return { embeds: [embed], components: [row] };
}

const fullNotice = (lobbyId) => {
  const members = lobbyRepo.listMembers(lobbyId);
  return {
    content: `${members.map(mention).join(' ')} Lobby penuh! Gas masuk game 🔥`,
    allowedMentions: { users: members },
  };
};

module.exports = { renderLobby, fullNotice };
