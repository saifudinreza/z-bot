const { Events, MessageFlags } = require('discord.js');
const logger = require('../lib/logger');
const { UserError } = require('../lib/userError');

const ERROR_MESSAGE = 'Waduh, ada yang error. Coba lagi bentar ya.';

async function replyError(interaction, content = ERROR_MESSAGE) {
  const payload = { content, flags: MessageFlags.Ephemeral };
  try {
    if (interaction.replied || interaction.deferred) await interaction.followUp(payload);
    else await interaction.reply(payload);
  } catch (error) {
    // Interaksi bisa sudah kedaluwarsa. Cukup dicatat.
    logger.warn('Gagal mengirim pesan error ke user', error);
  }
}

async function run(interaction, label, handler) {
  try {
    await handler.execute(interaction);
  } catch (error) {
    if (error instanceof UserError) return replyError(interaction, error.message);
    logger.error(`Error di ${label} (user ${interaction.user.id})`, error);
    await replyError(interaction);
  }
}

async function handleAutocomplete(interaction) {
  const command = interaction.client.commands.get(interaction.commandName);
  if (!command?.autocomplete) return;
  try {
    await command.autocomplete(interaction);
  } catch (error) {
    logger.error(`Error autocomplete /${interaction.commandName}`, error);
  }
}

module.exports = {
  name: Events.InteractionCreate,
  async execute(interaction) {
    if (interaction.isAutocomplete()) return handleAutocomplete(interaction);

    if (interaction.isChatInputCommand()) {
      const command = interaction.client.commands.get(interaction.commandName);
      if (!command) {
        logger.warn(`Command tidak dikenal: /${interaction.commandName}`);
        return replyError(interaction, 'Command ini sudah nggak ada.');
      }
      return run(interaction, `/${interaction.commandName}`, command);
    }

    if (interaction.isButton()) {
      const [prefix] = interaction.customId.split(':');
      const button = interaction.client.buttons.get(prefix);
      // Prefix tak terdaftar sengaja didiamkan: tombol itu bisa milik collector.
      if (!button) return;
      return run(interaction, `tombol ${prefix}`, button);
    }
  },
};
