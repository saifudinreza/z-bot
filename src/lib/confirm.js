const { ActionRowBuilder, ButtonBuilder, ButtonStyle, ComponentType, DiscordjsErrorCodes, MessageFlags } = require('discord.js');

// true hanya kalau "Ya" diklik. Batal dan timeout sama-sama false.
async function askConfirmation(interaction, content, { timeoutMs = 30_000 } = {}) {
  const yesId = `confirm:yes:${interaction.id}`;
  const noId = `confirm:no:${interaction.id}`;
  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(yesId).setLabel('Ya, lanjut').setStyle(ButtonStyle.Danger),
    new ButtonBuilder().setCustomId(noId).setLabel('Batal').setStyle(ButtonStyle.Secondary),
  );
  const payload = { content, components: [row] };

  let message;
  if (interaction.deferred || interaction.replied) {
    message = await interaction.editReply(payload);
  } else {
    const response = await interaction.reply({ ...payload, flags: MessageFlags.Ephemeral, withResponse: true });
    message = response.resource.message;
  }

  let click;
  try {
    click = await message.awaitMessageComponent({
      componentType: ComponentType.Button,
      filter: (i) => i.user.id === interaction.user.id && (i.customId === yesId || i.customId === noId),
      time: timeoutMs,
    });
  } catch (error) {
    if (error.code !== DiscordjsErrorCodes.InteractionCollectorError) throw error;
    await interaction.editReply({ content: '⌛ Waktu habis, dibatalkan.', components: [] });
    return false;
  }

  const confirmed = click.customId === yesId;
  await click.update({ content: confirmed ? '⏳ Diproses...' : 'Oke, dibatalkan.', components: [] });
  return confirmed;
}

module.exports = { askConfirmation };
