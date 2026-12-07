const { ActionRowBuilder, ButtonBuilder, ButtonStyle, ComponentType } = require('discord.js');
const logger = require('./logger');

function chunkItems(items, size) {
  const chunks = [];
  for (let i = 0; i < items.length; i += size) chunks.push(items.slice(i, i + size));
  return chunks;
}

// Interaksi harus sudah di-defer. `pages` berisi embed siap tampil.
async function paginate(interaction, pages, { timeoutMs = 120_000 } = {}) {
  if (pages.length === 1) return interaction.editReply({ embeds: [pages[0]] });

  const prevId = `page:prev:${interaction.id}`;
  const nextId = `page:next:${interaction.id}`;
  let index = 0;
  const row = (disabled = false) =>
    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(prevId)
        .setEmoji('◀️')
        .setStyle(ButtonStyle.Secondary)
        .setDisabled(disabled || index === 0),
      new ButtonBuilder()
        .setCustomId(nextId)
        .setEmoji('▶️')
        .setStyle(ButtonStyle.Secondary)
        .setDisabled(disabled || index === pages.length - 1),
    );

  const message = await interaction.editReply({ embeds: [pages[index]], components: [row()] });
  const collector = message.createMessageComponentCollector({
    componentType: ComponentType.Button,
    filter: (i) => i.user.id === interaction.user.id,
    time: timeoutMs,
  });

  // Listener collector tidak lewat handler error utama, jadi ditangkap di sini.
  collector.on('collect', (i) => {
    index = i.customId === nextId ? Math.min(index + 1, pages.length - 1) : Math.max(index - 1, 0);
    i.update({ embeds: [pages[index]], components: [row()] }).catch((error) => logger.warn('Gagal ganti halaman', error));
  });
  collector.on('end', () => {
    interaction.editReply({ components: [row(true)] }).catch((error) => logger.warn('Gagal mematikan tombol halaman', error));
  });
}

module.exports = { paginate, chunkItems };
