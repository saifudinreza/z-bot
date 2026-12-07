const { MessageFlags, PermissionFlagsBits, SlashCommandBuilder } = require('discord.js');
const { hasPermission } = require('../../lib/permissions');
const { removeMember } = require('../../lib/removeMember');
const { refuse, NO_PERMISSION } = require('../../lib/replies');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('kick')
    .setDescription('Keluarkan member dari server')
    .setDefaultMemberPermissions(PermissionFlagsBits.KickMembers)
    .addUserOption((o) => o.setName('member').setDescription('Membernya').setRequired(true))
    .addStringOption((o) => o.setName('alasan').setDescription('Alasannya').setMaxLength(200)),

  async execute(interaction) {
    if (!hasPermission(interaction, PermissionFlagsBits.KickMembers)) return refuse(interaction, NO_PERMISSION);
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const user = interaction.options.getUser('member');
    const reason = interaction.options.getString('alasan');
    await removeMember(interaction, user, {
      action: 'kick',
      permission: PermissionFlagsBits.KickMembers,
      reason,
      perform: (audit) => interaction.guild.members.kick(user.id, audit),
    });
  },
};
