const { SlashCommandBuilder } = require('discord.js');
const musicService = require('../../services/musicService');

module.exports = {
  data: new SlashCommandBuilder().setName('leave').setDescription('Suruh Zare keluar dari voice'),

  async execute(interaction) {
    await musicService.leave(interaction.guild);
    await interaction.reply('👋 Dadah.');
  },
};
