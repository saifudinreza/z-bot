const { EmbedBuilder, MessageFlags, SlashCommandBuilder } = require('discord.js');
const squadRepo = require('../../repositories/squadRepo');
const inviteService = require('../../services/inviteService');
const { askConfirmation } = require('../../lib/confirm');
const { paginate, chunkItems } = require('../../lib/paginate');
const { addModeOption, addTimeOption, addMessageOption, readInviteOptions } = require('../../lib/inviteOptions');
const { parseUserIds, mention } = require('../../lib/text');
const { safeText } = require('../../lib/replies');

const MAX_MEMBERS = 10;
const PER_PAGE = 5;

const nameOption = (option) => option.setName('nama').setDescription('Nama squad').setRequired(true).setMaxLength(30);

const data = new SlashCommandBuilder()
  .setName('squad')
  .setDescription('Squad mabar langganan kamu')
  .addSubcommand((sub) =>
    sub
      .setName('simpan')
      .setDescription('Simpan squad baru')
      .addStringOption(nameOption)
      .addStringOption((option) =>
        option.setName('anggota').setDescription('Tag anggotanya, maks. 10').setRequired(true).setMaxLength(1000),
      ),
  )
  .addSubcommand((sub) => {
    sub
      .setName('ajak')
      .setDescription('Ajak semua anggota squad')
      .addStringOption((option) => nameOption(option).setAutocomplete(true));
    addModeOption(sub);
    addTimeOption(sub);
    addMessageOption(sub);
    return sub;
  })
  .addSubcommand((sub) => sub.setName('list').setDescription('Daftar squad kamu'))
  .addSubcommand((sub) =>
    sub
      .setName('hapus')
      .setDescription('Hapus squad')
      .addStringOption((option) => nameOption(option).setAutocomplete(true)),
  );

const ephemeral = (interaction, content) => interaction.reply({ content, flags: MessageFlags.Ephemeral });

async function save(interaction, name) {
  const { guildId, user } = interaction;
  const members = parseUserIds(interaction.options.getString('anggota', true)).filter((id) => id !== user.id);
  if (!name) return ephemeral(interaction, 'Nama squad-nya jangan kosong.');
  if (members.length === 0) return ephemeral(interaction, 'Tag anggotanya pakai @ ya, contoh: `@Budi @Andi`.');
  if (members.length > MAX_MEMBERS) return ephemeral(interaction, `Maksimal ${MAX_MEMBERS} anggota per squad.`);

  const saved = `✅ Squad **${safeText(name)}** disimpan: ${members.map(mention).join(' ')}`;
  if (!squadRepo.findByName(guildId, user.id, name)) {
    squadRepo.create(guildId, user.id, name, members);
    return ephemeral(interaction, saved);
  }

  const confirmed = await askConfirmation(interaction, `Squad **${safeText(name)}** sudah ada. Mau ditimpa?`);
  if (!confirmed) return;
  // Cek ulang: squad bisa berubah selama menunggu konfirmasi.
  const current = squadRepo.findByName(guildId, user.id, name);
  if (current) squadRepo.setMembers(current.id, members);
  else squadRepo.create(guildId, user.id, name, members);
  await interaction.editReply({ content: saved, components: [] });
}

async function list(interaction) {
  const squads = squadRepo.listByOwner(interaction.guildId, interaction.user.id);
  if (squads.length === 0) return ephemeral(interaction, 'Kamu belum punya squad. Bikin pakai `/squad simpan`.');

  const pages = chunkItems(squads, PER_PAGE).map((chunk, i, all) =>
    new EmbedBuilder()
      .setColor(0x5865f2)
      .setTitle('Squad kamu')
      .addFields(chunk.map((squad) => ({ name: safeText(squad.name), value: squad.members.map(mention).join(' ') })))
      .setFooter({ text: `Halaman ${i + 1}/${all.length} · Total ${squads.length} squad` }),
  );
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  await paginate(interaction, pages);
}

async function invite(interaction, squad) {
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  const result = await inviteService.sendInvites({
    guild: interaction.guild,
    channel: interaction.channel,
    inviter: interaction.member,
    targetIds: squad.members,
    ...readInviteOptions(interaction),
  });

  let content = result.ok ? inviteService.summarize(result) : result.reason;
  if (result.notMember.length > 0) {
    content += `\nSudah keluar server, dilewati: ${result.notMember.map(mention).join(' ')}`;
  }
  await interaction.editReply(content);
}

module.exports = {
  data,

  async autocomplete(interaction) {
    const names = squadRepo.searchNames(interaction.guildId, interaction.user.id, interaction.options.getFocused());
    await interaction.respond(names.map((name) => ({ name, value: name })));
  },

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    if (sub === 'list') return list(interaction);

    const name = interaction.options.getString('nama', true).trim();
    if (sub === 'simpan') return save(interaction, name);

    const squad = squadRepo.findByName(interaction.guildId, interaction.user.id, name);
    if (!squad) return ephemeral(interaction, 'Squad itu nggak ketemu. Cek `/squad list`.');
    if (sub === 'ajak') return invite(interaction, squad);

    squadRepo.delete(squad.id);
    return ephemeral(interaction, `🗑️ Squad **${safeText(squad.name)}** dihapus.`);
  },
};
