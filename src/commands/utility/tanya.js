const { SlashCommandBuilder } = require('discord.js');
const aiService = require('../../services/aiService');
const { safeText } = require('../../lib/replies');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('tanya')
    .setDescription('Tanya atau ngobrol sama Z bot (AI)')
    .addStringOption((option) =>
      option.setName('pertanyaan').setDescription('Mau nanya apa?').setRequired(true).setMaxLength(1000),
    ),

  async execute(interaction) {
    const question = interaction.options.getString('pertanyaan', true);
    // AI bisa lebih lama dari batas 3 detik interaksi.
    await interaction.deferReply();
    const answer = await aiService.ask({
      userId: interaction.user.id,
      name: interaction.member?.displayName ?? interaction.user.username,
      channelId: interaction.channelId,
      question,
    });
    // Pertanyaannya ikut ditampilkan, karena yang lain tidak melihat isi command.
    const quoted = safeText(question.replace(/\s+/g, ' ')).slice(0, 150);
    await interaction.editReply(`> ${quoted}\n${answer}`.slice(0, 2000));
  },
};
