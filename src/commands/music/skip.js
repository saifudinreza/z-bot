const { SlashCommandBuilder } = require('discord.js');
const { assertAllowed, canControl } = require('../../music/guards');
const { cleanText } = require('../../music/ui');
const musicService = require('../../services/musicService');

module.exports = {
  data: new SlashCommandBuilder().setName('skip').setDescription('Lewati lagu yang lagi diputar'),

  async execute(interaction) {
    assertAllowed(canControl(interaction.member));
    const track = musicService.skip(interaction.guildId);
    await interaction.reply(`⏭️ Skip **${cleanText(track.title)}**.`);
  },
};
