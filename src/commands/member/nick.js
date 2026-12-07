const { PermissionFlagsBits, SlashCommandBuilder, escapeMarkdown } = require('discord.js');
const { logAction } = require('../../lib/modLog');
const { auditReason, checkMemberAction, hasPermission } = require('../../lib/permissions');
const { refuse, NO_PERMISSION } = require('../../lib/replies');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('nick')
    .setDescription('Ganti atau reset nickname member')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageNicknames)
    .addUserOption((o) => o.setName('member').setDescription('Membernya').setRequired(true))
    .addStringOption((o) => o.setName('nama').setDescription('Nickname baru, kosongkan untuk reset').setMaxLength(32)),

  async execute(interaction) {
    if (!hasPermission(interaction, PermissionFlagsBits.ManageNicknames)) return refuse(interaction, NO_PERMISSION);

    const target = interaction.options.getMember('member');
    if (!target) return refuse(interaction, 'Dia nggak ada di server.');
    const check = checkMemberAction(interaction.member, target, 'nick');
    if (!check.ok) return refuse(interaction, check.reason);

    const name = interaction.options.getString('nama')?.trim() || null;
    const oldName = target.nickname;

    await interaction.deferReply();
    await target.setNickname(name, auditReason(interaction.user));

    await logAction(interaction.client, {
      action: 'nick',
      executor: interaction.user,
      target,
      details: [
        { name: 'Lama', value: oldName ? escapeMarkdown(oldName) : '-' },
        { name: 'Baru', value: name ? escapeMarkdown(name) : '(direset)' },
      ],
    });
    await interaction.editReply(
      name ? `✅ Nickname ${target} diganti jadi **${escapeMarkdown(name)}**.` : `✅ Nickname ${target} direset.`,
    );
  },
};
