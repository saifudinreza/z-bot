const { SlashCommandBuilder } = require('discord.js');
const { assertAllowed, canControl } = require('../../music/guards');
const musicService = require('../../services/musicService');

module.exports = {
  data: new SlashCommandBuilder().setName('stop').setDescription('Hentikan musik, kosongkan antrean, dan keluar voice'),

  async execute(interaction) {
    assertAllowed(canControl(interaction.member));
    musicService.stop(interaction.guildId);
    await interaction.reply('⏹️ Musik dihentikan, antrean dikosongkan.');
  },
};
