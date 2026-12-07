// Tombol di pesan "Now playing": musik:toggle, musik:skip, musik:stop.
const { MessageFlags } = require('discord.js');
const { assertAllowed, canControl } = require('../music/guards');
const musicService = require('../services/musicService');

const ACTIONS = {
  toggle: (guildId) => (musicService.togglePause(guildId) ? '⏸️ Dijeda.' : '▶️ Lanjut.'),
  skip: (guildId) => {
    musicService.skip(guildId);
    return '⏭️ Di-skip.';
  },
  stop: (guildId) => {
    musicService.stop(guildId);
    return '⏹️ Musik dihentikan.';
  },
};

module.exports = {
  prefix: 'musik',

  async execute(interaction) {
    const action = ACTIONS[interaction.customId.split(':')[1]];
    if (!action) return;
    assertAllowed(canControl(interaction.member));
    await interaction.reply({ content: action(interaction.guildId), flags: MessageFlags.Ephemeral });
  },
};
