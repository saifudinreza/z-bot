const { MessageFlags, PermissionFlagsBits, RESTJSONErrorCodes, SlashCommandBuilder, escapeMarkdown } = require('discord.js');
const { logAction } = require('../../lib/modLog');
const { auditReason, hasPermission } = require('../../lib/permissions');
const { refuse, NO_PERMISSION } = require('../../lib/replies');

const ID_PATTERN = /^\d{17,20}$/;

module.exports = {
  data: new SlashCommandBuilder()
    .setName('unban')
    .setDescription('Buka ban user')
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
    .addStringOption((o) =>
      o.setName('user_id').setDescription('Pilih dari daftar atau ketik ID').setRequired(true).setAutocomplete(true),
    ),

  async autocomplete(interaction) {
    // Daftar ban juga rahasia: jangan tampilkan ke yang tidak berizin.
    if (!hasPermission(interaction, PermissionFlagsBits.BanMembers)) return interaction.respond([]);

    const typed = interaction.options.getFocused().toLowerCase();
    const bans = await interaction.guild.bans.fetch();
    const choices = [...bans.values()]
      .filter(({ user }) => user.id.includes(typed) || user.username.toLowerCase().includes(typed))
      .slice(0, 25)
      .map(({ user }) => ({ name: `${user.username} (${user.id})`.slice(0, 100), value: user.id }));
    await interaction.respond(choices);
  },

  async execute(interaction) {
    if (!hasPermission(interaction, PermissionFlagsBits.BanMembers)) return refuse(interaction, NO_PERMISSION);

    const userId = interaction.options.getString('user_id').trim();
    if (!ID_PATTERN.test(userId)) return refuse(interaction, 'Format ID salah.');

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    let user;
    try {
      user = await interaction.guild.bans.remove(userId, auditReason(interaction.user));
    } catch (error) {
      if (error.code === RESTJSONErrorCodes.UnknownBan || error.code === RESTJSONErrorCodes.UnknownUser) {
        return refuse(interaction, "User itu nggak lagi di-ban.");
      }
      throw error;
    }

    await logAction(interaction.client, { action: 'unban', executor: interaction.user, target: { id: userId } });
    await interaction.editReply(`✅ ${user ? escapeMarkdown(user.username) : userId} sudah di-unban.`);
  },
};
