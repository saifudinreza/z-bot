const { SlashCommandBuilder } = require('discord.js');
const { assertAllowed, canControl } = require('../../music/guards');
const musicService = require('../../services/musicService');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('volume')
    .setDescription('Lihat atau atur volume musik')
    .addIntegerOption((option) =>
      option.setName('nilai').setDescription('0 sampai 100').setMinValue(0).setMaxValue(100),
    ),

  async execute(interaction) {
    assertAllowed(canControl(interaction.member));
    const value = interaction.options.getInteger('nilai');
    if (value !== null) musicService.setVolume(interaction.guildId, value);
    await interaction.reply(`🔊 Volume: ${value ?? musicService.getQueue(interaction.guildId).volume}%`);
  },
};
