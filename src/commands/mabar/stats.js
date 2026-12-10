const { EmbedBuilder, MessageFlags, SlashCommandBuilder } = require('discord.js');
const statsRepo = require('../../repositories/statsRepo');
const { periodStart } = require('../../lib/wib');

const PERIODS = { minggu: 'Minggu ini', bulan: 'Bulan ini', semua: 'Semua' };
const MEDALS = ['🥇', '🥈', '🥉'];
const COLOR = 0x8b5cf6;

module.exports = {
  data: new SlashCommandBuilder()
    .setName('stats')
    .setDescription('Statistik mabar')
    .addSubcommand((sub) =>
      sub
        .setName('top')
        .setDescription('Siapa paling sering ikut mabar')
        .addStringOption((o) =>
          o
            .setName('periode')
            .setDescription('Default Semua')
            .addChoices(...Object.entries(PERIODS).map(([value, name]) => ({ name, value }))),
        ),
    )
    .addSubcommand((sub) => sub.setName('aku').setDescription('Statistik mabar kamu')),

  async execute(interaction) {
    if (interaction.options.getSubcommand() === 'aku') {
      const { invited, gas, lobbies } = statsRepo.personal(interaction.guildId, interaction.user.id);
      const percent = invited > 0 ? Math.round((gas / invited) * 100) : 0;
      const embed = new EmbedBuilder()
        .setColor(COLOR)
        .setTitle('Statistik mabar kamu')
        .addFields(
          { name: 'Diajak', value: `${invited}x`, inline: true },
          { name: 'Gas', value: `${gas}x (${percent}%)`, inline: true },
          { name: 'Ikut lobby', value: `${lobbies}x`, inline: true },
        );
      return interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
    }

    const period = interaction.options.getString('periode') ?? 'semua';
    const rows = statsRepo.top(interaction.guildId, periodStart(period));
    if (rows.length === 0) {
      return interaction.reply({ content: 'Belum ada data mabar di periode ini.', flags: MessageFlags.Ephemeral });
    }

    const embed = new EmbedBuilder()
      .setColor(COLOR)
      .setTitle(`🏆 Paling rajin mabar: ${PERIODS[period]}`)
      .setDescription(rows.map((r, i) => `${MEDALS[i] ?? `${i + 1}.`} <@${r.user_id}> · ${r.total}x`).join('\n'))
      .setFooter({ text: 'Dihitung dari jawaban Gas + ikut lobby' });
    return interaction.reply({ embeds: [embed] });
  },
};
