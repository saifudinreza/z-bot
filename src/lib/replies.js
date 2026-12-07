const { MessageFlags, escapeMarkdown } = require('discord.js');

// Penolakan yang sudah diperkirakan: balasan ephemeral, bukan error sistem.
function refuse(interaction, content) {
  if (interaction.deferred || interaction.replied) return interaction.editReply({ content, components: [] });
  return interaction.reply({ content, flags: MessageFlags.Ephemeral });
}

const NO_PERMISSION = 'Kamu nggak punya izin buat itu.';

// Untuk teks buatan user. escapeMarkdown tidak menutup masked link, jadi `[` di-escape juga.
const safeText = (text) => escapeMarkdown(text).replaceAll('[', '\\[');

module.exports = { refuse, safeText, NO_PERMISSION };
