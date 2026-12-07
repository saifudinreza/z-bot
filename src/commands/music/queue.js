const { MessageFlags, SlashCommandBuilder } = require('discord.js');
const { paginate } = require('../../lib/paginate');
const { queuePages } = require('../../music/ui');
const musicService = require('../../services/musicService');

module.exports = {
  data: new SlashCommandBuilder().setName('queue').setDescription('Lihat antrean lagu'),

  async execute(interaction) {
    const queue = musicService.getQueue(interaction.guildId);
    if (!queue) {
      return interaction.reply({ content: 'Antrean kosong. Tambah pakai `/play`.', flags: MessageFlags.Ephemeral });
    }
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    return paginate(interaction, queuePages(queue));
  },
};
