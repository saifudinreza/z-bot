const { SlashCommandBuilder } = require('discord.js');
const { assertAllowed, canControl } = require('../../music/guards');
const musicService = require('../../services/musicService');

module.exports = {
  data: new SlashCommandBuilder().setName('resume').setDescription('Lanjutkan lagu yang dijeda'),

  async execute(interaction) {
    assertAllowed(canControl(interaction.member));
    musicService.resume(interaction.guildId);
    await interaction.reply('▶️ Lanjut.');
  },
};
