const { PermissionFlagsBits, SlashCommandBuilder } = require('discord.js');
const { logAction } = require('../../lib/modLog');
const { auditReason, checkMemberAction, checkRoleAction, hasPermission } = require('../../lib/permissions');
const { refuse, NO_PERMISSION } = require('../../lib/replies');

const addOptions = (sub) =>
  sub
    .addUserOption((o) => o.setName('member').setDescription('Membernya').setRequired(true))
    .addRoleOption((o) => o.setName('role').setDescription('Rolenya').setRequired(true));

module.exports = {
  data: new SlashCommandBuilder()
    .setName('role')
    .setDescription('Tambah atau hapus role member')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
    .addSubcommand((sub) => addOptions(sub.setName('tambah').setDescription('Tambah role ke member')))
    .addSubcommand((sub) => addOptions(sub.setName('hapus').setDescription('Hapus role dari member'))),

  async execute(interaction) {
    if (!hasPermission(interaction, PermissionFlagsBits.ManageRoles)) return refuse(interaction, NO_PERMISSION);

    const adding = interaction.options.getSubcommand() === 'tambah';
    const target = interaction.options.getMember('member');
    const role = interaction.options.getRole('role');
    if (!target) return refuse(interaction, 'Dia nggak ada di server.');

    for (const check of [checkMemberAction(interaction.member, target, 'role'), checkRoleAction(interaction.member, role)]) {
      if (!check.ok) return refuse(interaction, check.reason);
    }

    const has = target.roles.cache.has(role.id);
    if (adding && has) return refuse(interaction, `${target} udah punya role ${role}.`);
    if (!adding && !has) return refuse(interaction, `${target} nggak punya role ${role}.`);

    await interaction.deferReply();
    const reason = auditReason(interaction.user);
    if (adding) await target.roles.add(role, reason);
    else await target.roles.remove(role, reason);

    await logAction(interaction.client, {
      action: adding ? 'roleAdd' : 'roleRemove',
      executor: interaction.user,
      target,
      details: [{ name: 'Role', value: `${role}` }],
    });
    await interaction.editReply(
      adding ? `✅ Role ${role} ditambahkan ke ${target}.` : `✅ Role ${role} dihapus dari ${target}.`,
    );
  },
};
