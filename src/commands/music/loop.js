const { SlashCommandBuilder } = require('discord.js');
const { assertAllowed, canControl } = require('../../music/guards');
const { LOOP_LABELS } = require('../../music/ui');
const musicService = require('../../services/musicService');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('loop')
    .setDescription('Ulang lagu atau antrean')
    .addStringOption((option) =>
      option
        .setName('mode')
        .setDescription('Mode ulang')
        .setRequired(true)
        .addChoices(...Object.entries(LOOP_LABELS).map(([value, name]) => ({ name, value }))),
    ),

  async execute(interaction) {
    assertAllowed(canControl(interaction.member));
    const mode = interaction.options.getString('mode', true);
    musicService.setLoop(interaction.guildId, mode);
    await interaction.reply(`🔁 Loop: ${LOOP_LABELS[mode]}`);
  },
};
