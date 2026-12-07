const { MessageFlags, SlashCommandBuilder } = require('discord.js');
const { nowPlayingDetail } = require('../../music/ui');
const musicService = require('../../services/musicService');

module.exports = {
  data: new SlashCommandBuilder().setName('nowplaying').setDescription('Lagu yang lagi diputar dan progresnya'),

  async execute(interaction) {
    const queue = musicService.getQueue(interaction.guildId);
    if (!queue) {
      return interaction.reply({ content: 'Nggak ada lagu yang lagi diputar.', flags: MessageFlags.Ephemeral });
    }
    return interaction.reply({ embeds: [nowPlayingDetail(queue)] });
  },
};
