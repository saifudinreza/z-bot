const { PermissionFlagsBits, SlashCommandBuilder, escapeMarkdown, time } = require('discord.js');
const { logAction } = require('../../lib/modLog');
const { auditReason, checkMemberAction, hasPermission } = require('../../lib/permissions');
const { refuse, NO_PERMISSION } = require('../../lib/replies');

// Milidetik. 0 = lepas timeout.
const DURATIONS = [
  { name: '60 detik', value: 60_000 },
  { name: '5 menit', value: 300_000 },
  { name: '10 menit', value: 600_000 },
  { name: '1 jam', value: 3_600_000 },
  { name: '1 hari', value: 86_400_000 },
  { name: '1 minggu', value: 604_800_000 },
  { name: 'Lepas timeout', value: 0 },
];

module.exports = {
  data: new SlashCommandBuilder()
    .setName('timeout')
    .setDescription('Bisukan member sementara')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption((o) => o.setName('member').setDescription('Membernya').setRequired(true))
    .addIntegerOption((o) =>
      o.setName('durasi').setDescription('Berapa lama').setRequired(true).addChoices(...DURATIONS),
    )
    .addStringOption((o) => o.setName('alasan').setDescription('Alasannya').setMaxLength(200)),

  async execute(interaction) {
    if (!hasPermission(interaction, PermissionFlagsBits.ModerateMembers)) return refuse(interaction, NO_PERMISSION);

    const target = interaction.options.getMember('member');
    if (!target) return refuse(interaction, 'Dia nggak ada di server.');
    const check = checkMemberAction(interaction.member, target, 'timeout');
    if (!check.ok) return refuse(interaction, check.reason);

    const duration = interaction.options.getInteger('durasi');
    const reason = interaction.options.getString('alasan');
    const label = DURATIONS.find((d) => d.value === duration).name;
    if (duration === 0 && !target.isCommunicationDisabled()) {
      return refuse(interaction, `${target} lagi nggak di-timeout.`);
    }

    await interaction.deferReply();
    const updated = await target.timeout(duration || null, auditReason(interaction.user, reason));

    await logAction(interaction.client, {
      action: duration ? 'timeout' : 'untimeout',
      executor: interaction.user,
      target,
      reason,
      details: duration ? [{ name: 'Durasi', value: label }] : [],
    });

    if (!duration) return interaction.editReply(`✅ Timeout ${target} dilepas.`);
    const reasonText = reason ? ` Alasan: ${escapeMarkdown(reason)}.` : '';
    await interaction.editReply(
      `⏱️ ${target} di-timeout ${label}.${reasonText} Selesai ${time(updated.communicationDisabledUntil, 'R')}.`,
    );
  },
};
