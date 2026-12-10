const { EmbedBuilder, MessageFlags, PermissionFlagsBits, SlashCommandBuilder } = require('discord.js');
const scheduleRepo = require('../../repositories/scheduleRepo');
const squadRepo = require('../../repositories/squadRepo');
const guildSettingsRepo = require('../../repositories/guildSettingsRepo');
const scheduleService = require('../../services/scheduleService');
const { addModeOption, addMessageOption, readInviteOptions } = require('../../lib/inviteOptions');
const { canSend, missingSendPermission } = require('../../lib/channels');
const { hasPermission } = require('../../lib/permissions');
const { paginate, chunkItems } = require('../../lib/paginate');
const { refuse, safeText } = require('../../lib/replies');

const PER_PAGE = 5;
const { DAYS, MAX_PER_USER, dayLabel } = scheduleService;

const data = new SlashCommandBuilder()
  .setName('jadwal')
  .setDescription('Pengingat jadwal mabar rutin')
  .addSubcommand((sub) => {
    sub
      .setName('tambah')
      .setDescription('Tambah jadwal mingguan')
      .addStringOption((o) =>
        o
          .setName('hari')
          .setDescription('Malam apa')
          .setRequired(true)
          .addChoices(...Object.entries(DAYS).map(([value, { label }]) => ({ name: label, value }))),
      )
      .addStringOption((o) =>
        o.setName('jam').setDescription('Jam WIB, misal 20:00').setRequired(true).setMaxLength(5),
      );
    addModeOption(sub);
    sub.addStringOption((o) =>
      o.setName('squad').setDescription('Squad yang di-mention').setMaxLength(30).setAutocomplete(true),
    );
    addMessageOption(sub);
    return sub;
  })
  .addSubcommand((sub) => sub.setName('list').setDescription('Daftar jadwal mabar'))
  .addSubcommand((sub) =>
    sub
      .setName('hapus')
      .setDescription('Hapus jadwal')
      .addIntegerOption((o) => o.setName('id').setDescription('Jadwalnya').setRequired(true).setAutocomplete(true)),
  );

// Admin boleh menghapus jadwal siapa pun, yang lain hanya miliknya.
const canManage = (interaction, schedule) =>
  schedule.creator_id === interaction.user.id || hasPermission(interaction, PermissionFlagsBits.ManageGuild);

const ephemeral = (interaction, content) => interaction.reply({ content, flags: MessageFlags.Ephemeral });

async function add(interaction) {
  const time = scheduleService.parseTime(interaction.options.getString('jam', true));
  if (!time) return refuse(interaction, 'Format jamnya `HH:MM` ya, dari 00:00 sampai 23:59.');

  const squadName = interaction.options.getString('squad')?.trim();
  const squad = squadName ? squadRepo.findByName(interaction.guildId, interaction.user.id, squadName) : null;
  if (squadName && !squad) return refuse(interaction, 'Squad itu nggak ketemu. Cek `/squad list`.');

  const override = guildSettingsRepo.get(interaction.guildId).schedule_channel_id;
  const channel = override ? await interaction.guild.channels.fetch(override).catch(() => null) : interaction.channel;
  if (!channel) return refuse(interaction, 'Channel jadwal sudah nggak ada. Minta admin atur `/setup jadwal`.');
  const missing = missingSendPermission(channel);
  if (missing) return refuse(interaction, missing);
  // Jadwal tidak boleh jadi jalan memposting ke channel yang pembuatnya sendiri tidak bisa tulisi.
  if (!canSend(channel, interaction.member)) {
    return refuse(interaction, `Kamu nggak bisa kirim pesan di ${channel}, jadi nggak bisa bikin jadwal ke situ.`);
  }

  const day = interaction.options.getString('hari', true);
  const { mode, message } = readInviteOptions(interaction);
  const id = scheduleService.create({
    guildId: interaction.guildId,
    channelId: channel.id,
    creatorId: interaction.user.id,
    day,
    time,
    mode,
    squadId: squad?.id ?? null,
    message,
  });
  if (!id) return refuse(interaction, `Maksimal ${MAX_PER_USER} jadwal per orang. Hapus dulu salah satu.`);

  return ephemeral(
    interaction,
    `✅ Jadwal #${id} disimpan: **${DAYS[day].label} ${time} WIB** (${mode}), diumumkan di ${channel}.`,
  );
}

const squadLabel = (squadId) => (squadId ? safeText(squadRepo.getName(squadId)) : '-');

async function list(interaction) {
  const schedules = scheduleRepo.listByGuild(interaction.guildId);
  if (schedules.length === 0) return ephemeral(interaction, 'Belum ada jadwal. Bikin pakai `/jadwal tambah`.');

  const pages = chunkItems(schedules, PER_PAGE).map((chunk, i, all) =>
    new EmbedBuilder()
      .setColor(0x8b5cf6)
      .setTitle('Jadwal mabar')
      .addFields(
        chunk.map((s) => ({
          name: `#${s.id} · ${dayLabel(s.days)} ${s.time} WIB · ${s.mode}`,
          value: `Dibuat <@${s.creator_id}> · Squad: ${squadLabel(s.squad_id)}${s.message ? `\n💬 ${safeText(s.message)}` : ''}`,
        })),
      )
      .setFooter({ text: `Halaman ${i + 1}/${all.length} · Total ${schedules.length} jadwal` }),
  );
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  await paginate(interaction, pages);
}

module.exports = {
  data,

  async autocomplete(interaction) {
    const focused = interaction.options.getFocused(true);
    if (focused.name === 'squad') {
      const names = squadRepo.searchNames(interaction.guildId, interaction.user.id, focused.value);
      return interaction.respond(names.map((name) => ({ name, value: name })));
    }

    const typed = String(focused.value).toLowerCase();
    const choices = scheduleRepo
      .listByGuild(interaction.guildId)
      .filter((s) => canManage(interaction, s))
      .map((s) => ({ name: `#${s.id} ${dayLabel(s.days)} ${s.time} ${s.mode}`, value: s.id }))
      .filter((choice) => choice.name.toLowerCase().includes(typed))
      .slice(0, 25);
    return interaction.respond(choices);
  },

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    if (sub === 'tambah') return add(interaction);
    if (sub === 'list') return list(interaction);

    const schedule = scheduleRepo.get(interaction.options.getInteger('id', true), interaction.guildId);
    if (!schedule || !canManage(interaction, schedule)) {
      return refuse(interaction, 'Jadwal itu nggak ketemu atau bukan punyamu.');
    }
    scheduleRepo.delete(schedule.id);
    return ephemeral(interaction, `🗑️ Jadwal #${schedule.id} dihapus.`);
  },
};
