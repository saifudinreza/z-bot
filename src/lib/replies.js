const { MessageFlags } = require('discord.js');

// Penolakan yang sudah diperkirakan: balasan ephemeral, bukan error sistem.
function refuse(interaction, content) {
  if (interaction.deferred || interaction.replied) return interaction.editReply({ content, components: [] });
  return interaction.reply({ content, flags: MessageFlags.Ephemeral });
}

const NO_PERMISSION = 'Kamu nggak punya izin buat itu.';

module.exports = { refuse, NO_PERMISSION };
