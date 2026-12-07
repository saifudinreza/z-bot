const { MessageFlags, PermissionFlagsBits, SlashCommandBuilder } = require('discord.js');
const { isBanned } = require('../../lib/bans');
const { hasPermission } = require('../../lib/permissions');
const { removeMember } = require('../../lib/removeMember');
const { refuse, NO_PERMISSION } = require('../../lib/replies');

// Detik pesan terakhir yang ikut dihapus.
const DELETE_CHOICES = [
  { name: 'Jangan hapus', value: 0 },
  { name: '1 jam terakhir', value: 3600 },
  { name: '24 jam terakhir', value: 86_400 },
  { name: '7 hari terakhir', value: 604_800 },
];

module.exports = {
  data: new SlashCommandBuilder()
    .setName('ban')
    .setDescription('Ban user, termasuk yang sudah nggak ada di server')
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
    .addUserOption((o) => o.setName('user').setDescription('Usernya').setRequired(true))
    .addStringOption((o) => o.setName('alasan').setDescription('Alasannya').setMaxLength(200))
    .addIntegerOption((o) =>
      o.setName('hapus_pesan').setDescription('Hapus pesan terakhirnya').addChoices(...DELETE_CHOICES),
    ),

  async execute(interaction) {
    if (!hasPermission(interaction, PermissionFlagsBits.BanMembers)) return refuse(interaction, NO_PERMISSION);
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const user = interaction.options.getUser('user');
    const reason = interaction.options.getString('alasan');
    const deleteMessageSeconds = interaction.options.getInteger('hapus_pesan') ?? 0;

    await removeMember(interaction, user, {
      action: 'ban',
      permission: PermissionFlagsBits.BanMembers,
      reason,
      isBanned,
      details: [{ name: 'Hapus pesan', value: DELETE_CHOICES.find((c) => c.value === deleteMessageSeconds).name }],
      perform: (audit) => interaction.guild.bans.create(user.id, { reason: audit, deleteMessageSeconds }),
    });
  },
};
