const { SlashCommandBuilder } = require('discord.js');
const { assertAllowed, canJoin } = require('../../music/guards');
const { cleanText, trackLine } = require('../../music/ui');
const musicService = require('../../services/musicService');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('play')
    .setDescription('Putar lagu dari SoundCloud, atau masukkan ke antrean')
    .addStringOption((option) =>
      option.setName('lagu').setDescription('Judul atau link SoundCloud').setRequired(true).setMaxLength(200),
    ),

  async execute(interaction) {
    assertAllowed(canJoin(interaction.member));
    // Pencarian bisa lebih dari 3 detik.
    await interaction.deferReply();

    const { track, queued, position, playlist } = await musicService.play({
      member: interaction.member,
      textChannel: interaction.channel,
      query: interaction.options.getString('lagu', true),
    });

    if (playlist) {
      return interaction.editReply(`➕ ${playlist.count} lagu dari playlist **${cleanText(playlist.title)}** masuk antrean.`);
    }
    if (queued) {
      return interaction.editReply(`➕ **${cleanText(track.title)}** masuk antrean, posisi #${position}.`);
    }
    return interaction.editReply(`▶️ Memutar ${trackLine(track)}`);
  },
};
