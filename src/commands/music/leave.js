const { SlashCommandBuilder } = require('discord.js');
const { assertAllowed, canLeave } = require('../../music/guards');
const musicService = require('../../services/musicService');

module.exports = {
  data: new SlashCommandBuilder().setName('leave').setDescription('Suruh Zare keluar dari voice'),

  async execute(interaction) {
    assertAllowed(canLeave(interaction.member));
    musicService.leave(interaction.guild);
    await interaction.reply('👋 Dadah.');
  },
};
