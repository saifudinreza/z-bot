const { MessageFlags, SlashCommandBuilder } = require('discord.js');
const inviteService = require('../../services/inviteService');
const { addModeOption, addTimeOption, addMessageOption, readInviteOptions } = require('../../lib/inviteOptions');
const { parseUserIds } = require('../../lib/text');

const data = new SlashCommandBuilder()
  .setName('ajak')
  .setDescription('Ajak teman mabar lewat DM')
  // String, bukan opsi user: supaya bisa mengetik beberapa mention sekaligus.
  .addStringOption((option) =>
    option.setName('teman').setDescription('Tag temannya, misal @Budi @Andi').setRequired(true).setMaxLength(1000),
  );
addModeOption(data);
addTimeOption(data);
addMessageOption(data);

module.exports = {
  data,

  async execute(interaction) {
    const targetIds = parseUserIds(interaction.options.getString('teman', true));
    if (targetIds.length === 0) {
      return interaction.reply({
        content: 'Tag temannya pakai @ ya, contoh: `@Budi @Andi`.',
        flags: MessageFlags.Ephemeral,
      });
    }

    // Kirim DM satu per satu bisa lebih dari 3 detik.
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const result = await inviteService.sendInvites({
      guild: interaction.guild,
      channel: interaction.channel,
      inviter: interaction.member,
      targetIds,
      ...readInviteOptions(interaction),
    });
    await interaction.editReply(result.ok ? inviteService.summarize(result) : result.reason);
  },
};
