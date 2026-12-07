const { SlashCommandBuilder } = require('discord.js');
const { assertAllowed, canControl } = require('../../music/guards');
const musicService = require('../../services/musicService');

module.exports = {
  data: new SlashCommandBuilder().setName('pause').setDescription('Jeda lagu'),

  async execute(interaction) {
    assertAllowed(canControl(interaction.member));
    musicService.pause(interaction.guildId);
    await interaction.reply('⏸️ Dijeda.');
  },
};
