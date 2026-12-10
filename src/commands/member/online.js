const { EmbedBuilder, SlashCommandBuilder } = require('discord.js');
const { STATUSES, playingMobileLegends } = require('../../lib/presence');

// Batas field 1024 karakter: sisakan ruang untuk "dan N lainnya".
function lines(presences) {
  const shown = [];
  let length = 0;
  for (const presence of presences) {
    const line = `<@${presence.userId}>${playingMobileLegends(presence) ? ' 🎮' : ''}`;
    if (length + line.length + 1 > 990) break;
    shown.push(line);
    length += line.length + 1;
  }
  const rest = presences.length - shown.length;
  return shown.join('\n') + (rest > 0 ? `\ndan ${rest} lainnya` : '');
}

module.exports = {
  data: new SlashCommandBuilder().setName('online').setDescription('Siapa yang lagi online'),

  async execute(interaction) {
    const { guild } = interaction;
    const people = [...guild.presences.cache.values()].filter(
      (p) => STATUSES[p.status] && !guild.members.cache.get(p.userId)?.user.bot,
    );

    const fields = Object.entries(STATUSES)
      .map(([status, name]) => ({ name, matches: people.filter((p) => p.status === status) }))
      .filter(({ matches }) => matches.length > 0)
      .map(({ name, matches }) => ({ name: `${name} (${matches.length})`, value: lines(matches) }));

    const embed = new EmbedBuilder()
      .setColor(0x8b5cf6)
      .setTitle('Siapa yang online')
      .setFooter({ text: '🎮 = kedeteksi main Mobile Legends (main dari HP sering nggak kedeteksi)' });
    if (fields.length > 0) embed.addFields(fields);
    else embed.setDescription('Lagi sepi, nggak ada yang online.');

    await interaction.reply({ embeds: [embed] });
  },
};
