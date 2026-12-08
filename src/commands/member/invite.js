const { ChannelType, MessageFlags, PermissionFlagsBits, SlashCommandBuilder, time } = require('discord.js');
const { logAction } = require('../../lib/modLog');
const { auditReason, hasPermission } = require('../../lib/permissions');
const { refuse, NO_PERMISSION } = require('../../lib/replies');

// Detik. 0 = selamanya.
const DURATIONS = [
  { name: '30 menit', value: 1800 },
  { name: '1 jam', value: 3600 },
  { name: '6 jam', value: 21_600 },
  { name: '12 jam', value: 43_200 },
  { name: '1 hari', value: 86_400 },
  { name: '7 hari', value: 604_800 },
  { name: 'Selamanya', value: 0 },
];
const NEEDED = [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.CreateInstantInvite];

module.exports = {
  data: new SlashCommandBuilder()
    .setName('invite')
    .setDescription('Buat link undangan server')
    // Bukan CreateInstantInvite: izin itu biasanya dimiliki semua orang.
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addIntegerOption((o) => o.setName('durasi').setDescription('Berlaku berapa lama').addChoices(...DURATIONS))
    .addIntegerOption((o) =>
      o.setName('max_pakai').setDescription('Maksimal dipakai, 0 = tak terbatas').setMinValue(0).setMaxValue(100),
    )
    .addChannelOption((o) =>
      o.setName('channel').setDescription('Channel tujuan').addChannelTypes(ChannelType.GuildText),
    ),

  async execute(interaction) {
    if (!hasPermission(interaction, PermissionFlagsBits.ManageGuild)) return refuse(interaction, NO_PERMISSION);

    const channel = interaction.options.getChannel('channel') ?? interaction.channel;
    if (typeof channel?.createInvite !== 'function') {
      return refuse(interaction, 'Di sini nggak bisa bikin invite. Pilih text channel lewat opsi `channel`.');
    }
    if (!channel.permissionsFor(interaction.member)?.has(NEEDED)) {
      return refuse(interaction, 'Kamu nggak punya izin bikin invite di channel itu.');
    }
    if (!channel.permissionsFor(interaction.guild.members.me)?.has(NEEDED)) {
      return refuse(interaction, 'Z bot belum punya izin bikin invite di channel itu.');
    }

    const maxAge = interaction.options.getInteger('durasi') ?? 86_400;
    const maxUses = interaction.options.getInteger('max_pakai') ?? 0;

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const invite = await channel.createInvite({ maxAge, maxUses, unique: true, reason: auditReason(interaction.user) });

    const duration = DURATIONS.find((d) => d.value === maxAge).name;
    const uses = maxUses ? `${maxUses} kali` : 'tak terbatas';
    await logAction(interaction.client, {
      action: 'invite',
      executor: interaction.user,
      details: [
        { name: 'Channel', value: `${channel}` },
        { name: 'Kode', value: invite.code },
        { name: 'Durasi', value: duration },
        { name: 'Batas pakai', value: uses },
      ],
    });

    const expiry = maxAge ? `Berlaku sampai ${time(invite.expiresAt, 'f')}` : 'Berlaku selamanya';
    await interaction.editReply(`${invite.url}\n${expiry}, maksimal pakai: ${uses}.`);
  },
};
