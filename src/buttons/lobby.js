// customId: lobby:<ikut|keluar|tutup>:<lobbyId>
const { MessageFlags } = require('discord.js');
const lobbyRepo = require('../repositories/lobbyRepo');
const { renderLobby, fullNotice } = require('../services/lobbyService');

const NOTICE_COOLDOWN_MS = 10 * 60 * 1000;
const REFUSALS = {
  already: 'Kamu udah ikut.',
  full: 'Lobby penuh.',
  host: 'Host nggak bisa keluar. Pakai tombol Tutup aja.',
  not_member: 'Kamu belum ikut lobby ini.',
};

module.exports = {
  prefix: 'lobby',

  async execute(interaction) {
    const [, action, rawId] = interaction.customId.split(':');
    const lobbyId = Number(rawId);
    const ephemeral = (content) => ({ content, flags: MessageFlags.Ephemeral });

    const lobby = Number.isInteger(lobbyId) ? lobbyRepo.get(lobbyId) : null;
    if (!lobby) return interaction.reply(ephemeral('Lobby sudah ditutup.'));

    // Sudah ditutup atau lewat 6 jam: matikan tombolnya sekalian.
    if (lobbyRepo.isClosed(lobby)) {
      await interaction.update(renderLobby(lobbyId));
      return interaction.followUp(ephemeral('Lobby sudah ditutup.'));
    }

    if (action === 'tutup') {
      if (interaction.user.id !== lobby.host_id) {
        return interaction.reply(ephemeral('Cuma host yang bisa nutup lobby.'));
      }
      lobbyRepo.setStatus(lobbyId, 'closed');
      return interaction.update(renderLobby(lobbyId));
    }

    if (action !== 'ikut' && action !== 'keluar') return;
    const result = (action === 'ikut' ? lobbyRepo.join : lobbyRepo.leave)(lobbyId, interaction.user.id);
    if (REFUSALS[result]) return interaction.reply(ephemeral(REFUSALS[result]));

    await interaction.update(renderLobby(lobbyId));
    // Dibatasi, supaya keluar-masuk berulang tidak dipakai untuk spam ping.
    if (result === 'filled' && lobbyRepo.claimFullNotice(lobbyId, NOTICE_COOLDOWN_MS)) {
      await interaction.followUp(fullNotice(lobbyId));
    }
  },
};
