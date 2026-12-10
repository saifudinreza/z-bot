const { ChannelType, EmbedBuilder, MessageFlags, PermissionFlagsBits, SlashCommandBuilder } = require('discord.js');
const guildSettingsRepo = require('../../repositories/guildSettingsRepo');
const { checkAutoRole, DEFAULT_MESSAGE } = require('../../services/welcomeService');
const { hasPermission } = require('../../lib/permissions');
const { refuse, NO_PERMISSION } = require('../../lib/replies');
const { missingSendPermission } = require('../../lib/channels');

const RESET = {
  sambutan: { welcome_channel_id: null, welcome_message: null },
  autorole: { auto_role_id: null },
  jadwal: { schedule_channel_id: null },
  log: { log_channel_id: null },
};

const channelOption = (option) =>
  option
    .setName('channel')
    .setDescription('Channelnya')
    .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
    .setRequired(true);

const data = new SlashCommandBuilder()
  .setName('setup')
  .setDescription('Pengaturan Vexa di server ini')
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
  .addSubcommand((sub) =>
    sub
      .setName('sambutan')
      .setDescription('Atur pesan sambutan member baru')
      .addChannelOption(channelOption)
      .addStringOption((o) =>
        o.setName('pesan').setDescription('Boleh pakai {user}, {server}, {jumlah}').setMaxLength(500),
      ),
  )
  .addSubcommand((sub) =>
    sub
      .setName('autorole')
      .setDescription('Role otomatis untuk member baru')
      .addRoleOption((o) => o.setName('role').setDescription('Rolenya').setRequired(true)),
  )
  .addSubcommand((sub) =>
    sub.setName('jadwal').setDescription('Channel pengumuman jadwal mabar').addChannelOption(channelOption),
  )
  .addSubcommand((sub) =>
    sub.setName('log').setDescription('Channel catatan aksi moderasi').addChannelOption(channelOption),
  )
  .addSubcommand((sub) => sub.setName('lihat').setDescription('Lihat semua pengaturan'))
  .addSubcommand((sub) =>
    sub
      .setName('hapus')
      .setDescription('Matikan satu pengaturan')
      .addStringOption((o) =>
        o
          .setName('pengaturan')
          .setDescription('Yang mau dimatikan')
          .setRequired(true)
          .addChoices(...Object.keys(RESET).map((name) => ({ name, value: name }))),
      ),
  );

function overview(guildId) {
  const settings = guildSettingsRepo.get(guildId);
  const channel = (id) => (id ? `<#${id}>` : null);
  return new EmbedBuilder()
    .setColor(0x8b5cf6)
    .setTitle('Pengaturan Vexa')
    .addFields(
      { name: 'Channel sambutan', value: channel(settings.welcome_channel_id) ?? 'Mati' },
      { name: 'Pesan sambutan', value: (settings.welcome_message || DEFAULT_MESSAGE).slice(0, 1024) },
      { name: 'Auto role', value: settings.auto_role_id ? `<@&${settings.auto_role_id}>` : 'Mati' },
      {
        name: 'Channel jadwal mabar',
        value: channel(settings.schedule_channel_id) ?? 'Ikut channel tempat jadwal dibuat',
      },
      { name: 'Channel log moderasi', value: channel(settings.log_channel_id) ?? 'Mati' },
    );
}

module.exports = {
  data,

  async execute(interaction) {
    if (!hasPermission(interaction, PermissionFlagsBits.ManageGuild)) return refuse(interaction, NO_PERMISSION);

    const sub = interaction.options.getSubcommand();
    const { guildId } = interaction;
    const reply = (content) => interaction.reply({ content, flags: MessageFlags.Ephemeral });

    if (sub === 'lihat') {
      return interaction.reply({ embeds: [overview(guildId)], flags: MessageFlags.Ephemeral });
    }

    if (sub === 'hapus') {
      const name = interaction.options.getString('pengaturan', true);
      // Mematikan auto role butuh izin yang sama dengan mengaturnya.
      if (name === 'autorole' && !hasPermission(interaction, PermissionFlagsBits.ManageRoles)) {
        return refuse(interaction, NO_PERMISSION);
      }
      guildSettingsRepo.set(guildId, RESET[name]);
      return reply(`✅ Pengaturan **${name}** dimatikan.`);
    }

    if (sub === 'autorole') {
      // ManageGuild saja tidak cukup untuk membagikan role.
      if (!hasPermission(interaction, PermissionFlagsBits.ManageRoles)) return refuse(interaction, NO_PERMISSION);
      const role = interaction.options.getRole('role', true);
      const check = checkAutoRole(interaction.member, role);
      if (!check.ok) return refuse(interaction, check.reason);
      guildSettingsRepo.set(guildId, { auto_role_id: role.id });
      return reply(`✅ Member baru akan dapat role ${role}.`);
    }

    const channel = interaction.options.getChannel('channel', true);
    const missing = missingSendPermission(channel);
    if (missing) return refuse(interaction, missing);

    if (sub === 'jadwal') {
      guildSettingsRepo.set(guildId, { schedule_channel_id: channel.id });
      return reply(`✅ Pengumuman jadwal mabar dikirim ke ${channel}.`);
    }

    if (sub === 'log') {
      guildSettingsRepo.set(guildId, { log_channel_id: channel.id });
      return reply(`✅ Aksi moderasi dicatat di ${channel}.`);
    }

    guildSettingsRepo.set(guildId, {
      welcome_channel_id: channel.id,
      welcome_message: interaction.options.getString('pesan')?.trim() || null,
    });
    return reply(`✅ Sambutan member baru dikirim ke ${channel}.`);
  },
};
