// Tombol di pesan "Now playing": musik:<toggle|skip|stop>:<id lagu>.
const { MessageFlags } = require('discord.js');
const { UserError } = require('../lib/userError');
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
    const [, name, trackId] = interaction.customId.split(':');
    const action = ACTIONS[name];
    if (!action) return;
    assertAllowed(canControl(interaction.member));
    // Pesan lama yang tombolnya gagal dimatikan tidak boleh mengatur lagu sekarang.
    if (trackId !== musicService.currentTrackId(interaction.guildId)) {
      throw new UserError('Tombol ini dari lagu yang lama.');
    }
    await interaction.reply({ content: action(interaction.guildId), flags: MessageFlags.Ephemeral });
  },
};
