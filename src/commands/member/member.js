const { EmbedBuilder, MessageFlags, PermissionFlagsBits, SlashCommandBuilder, time } = require('discord.js');
const { chunkItems, paginate } = require('../../lib/paginate');
const { hasPermission } = require('../../lib/permissions');
const { statusLabel } = require('../../lib/presence');
const { refuse, safeText, NO_PERMISSION } = require('../../lib/replies');

const PER_PAGE = 15;
const COLOR = 0x5865f2;

function roleList(member) {
  const roles = [...member.roles.cache.values()]
    .filter((role) => role.id !== member.guild.id)
    .sort((a, b) => b.comparePositionTo(a));
  if (roles.length === 0) return '-';

  const shown = [];
  let length = 0;
  for (const role of roles) {
    const text = role.toString();
    // Sisakan ruang untuk "dan N lainnya" (batas field 1024).
    if (length + text.length + 1 > 990) break;
    shown.push(text);
    length += text.length + 1;
  }
  const rest = roles.length - shown.length;
  return shown.join(' ') + (rest > 0 ? ` dan ${rest} lainnya` : '');
}

function infoEmbed(user, member) {
  const embed = new EmbedBuilder()
    .setColor(COLOR)
    .setTitle(safeText(member?.displayName ?? user.username))
    .setThumbnail((member ?? user).displayAvatarURL({ size: 256 }))
    .addFields(
      { name: 'Username', value: safeText(user.username), inline: true },
      { name: 'ID', value: user.id, inline: true },
      { name: 'Akun dibuat', value: time(user.createdAt, 'R'), inline: true },
    );

  if (!member) return embed.setDescription('Sudah nggak ada di server.');

  embed.addFields(
    { name: 'Nickname', value: member.nickname ? safeText(member.nickname) : '-', inline: true },
    { name: 'Gabung server', value: member.joinedAt ? time(member.joinedAt, 'R') : '-', inline: true },
    { name: 'Status', value: statusLabel(member.presence), inline: true },
    { name: 'Role', value: roleList(member) },
  );
  if (member.isCommunicationDisabled()) {
    embed.addFields({ name: 'Timeout', value: `Sampai ${time(member.communicationDisabledUntil, 'f')}` });
  }
  return embed;
}

async function info(interaction) {
  const picked = interaction.options.getUser('user');
  const user = picked ?? interaction.user;
  const member = picked ? interaction.options.getMember('user') : interaction.member;
  await interaction.reply({ embeds: [infoEmbed(user, member)] });
}

// REST, bukan guild.members.fetch(): lewat gateway dibatasi ketat kalau dipanggil berulang.
async function fetchAllMembers(guild) {
  const all = [];
  let after;
  for (;;) {
    const batch = await guild.members.list({ limit: 1000, after });
    all.push(...batch.values());
    if (batch.size < 1000) return all;
    after = batch.lastKey();
  }
}

async function list(interaction) {
  // Izin per subcommand tidak bisa diatur di Discord, jadi `list` dikunci di sini.
  if (!hasPermission(interaction, PermissionFlagsBits.ManageGuild)) return refuse(interaction, NO_PERMISSION);
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });

  const role = interaction.options.getRole('role');
  const members = (await fetchAllMembers(interaction.guild))
    .filter((m) => (role ? m.roles.cache.has(role.id) || role.id === interaction.guild.id : !m.user.bot))
    .sort((a, b) => (a.joinedTimestamp ?? 0) - (b.joinedTimestamp ?? 0));

  if (members.length === 0) return refuse(interaction, 'Nggak ada member dengan role itu.');

  const chunks = chunkItems(members, PER_PAGE);
  const pages = chunks.map((chunk, page) =>
    new EmbedBuilder()
      .setColor(COLOR)
      .setTitle('Daftar member')
      .setDescription(
        [
          ...(role ? [`Role: ${role}`, ''] : []),
          ...chunk.map((m, i) => `${page * PER_PAGE + i + 1}. ${m} · ${m.joinedAt ? time(m.joinedAt, 'd') : '-'}`),
        ].join('\n'),
      )
      .setFooter({ text: `Halaman ${page + 1}/${chunks.length} · Total ${members.length} member` }),
  );
  await paginate(interaction, pages);
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('member')
    .setDescription('Info dan daftar member')
    .addSubcommand((sub) =>
      sub
        .setName('info')
        .setDescription('Lihat info member')
        .addUserOption((o) => o.setName('user').setDescription('Siapa? Kosongkan untuk diri sendiri')),
    )
    .addSubcommand((sub) =>
      sub
        .setName('list')
        .setDescription('Daftar member (khusus admin)')
        .addRoleOption((o) => o.setName('role').setDescription('Filter per role')),
    ),

  execute(interaction) {
    return interaction.options.getSubcommand() === 'info' ? info(interaction) : list(interaction);
  },
};
