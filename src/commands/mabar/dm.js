const { MessageFlags, SlashCommandBuilder } = require('discord.js');
const dmSettingsRepo = require('../../repositories/dmSettingsRepo');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('dm')
    .setDescription('Atur DM ajakan mabar dari Z bot')
    .addSubcommand((sub) => sub.setName('off').setDescription('Berhenti terima DM ajakan'))
    .addSubcommand((sub) => sub.setName('on').setDescription('Terima DM ajakan lagi'))
    .addSubcommand((sub) => sub.setName('status').setDescription('Lihat pengaturan DM kamu')),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    const userId = interaction.user.id;
    let content;

    if (sub === 'off') {
      dmSettingsRepo.setDmEnabled(userId, false);
      content =
        'Oke, kamu nggak akan dapat DM ajakan dari Z bot lagi. Kalau ada yang ngajak, kamu di-mention di channel aja. Jadwal mabar rutin juga nggak akan mention kamu.';
    } else if (sub === 'on') {
      dmSettingsRepo.setDmEnabled(userId, true);
      content = 'Siap, DM ajakan aktif lagi.';
    } else {
      content = dmSettingsRepo.isDmEnabled(userId)
        ? 'DM ajakan kamu: **aktif**.'
        : 'DM ajakan kamu: **mati**. Nyalain lagi pakai `/dm on`.';
    }

    await interaction.reply({ content, flags: MessageFlags.Ephemeral });
  },
};
