const { SlashCommandBuilder } = require('discord.js');
const lobbyRepo = require('../../repositories/lobbyRepo');
const { renderLobby } = require('../../services/lobbyService');
const { addModeOption, addTimeOption, readInviteOptions } = require('../../lib/inviteOptions');

const DEFAULT_SLOTS = 5;

const data = new SlashCommandBuilder().setName('lobby').setDescription('Buka lobby mabar di channel ini');
addModeOption(data);
data.addIntegerOption((option) =>
  option.setName('slot').setDescription('Jumlah pemain (default 5)').setMinValue(2).setMaxValue(10),
);
addTimeOption(data);

module.exports = {
  data,

  async execute(interaction) {
    const { mode, timeText } = readInviteOptions(interaction);
    const lobbyId = lobbyRepo.create({
      guildId: interaction.guildId,
      channelId: interaction.channelId,
      hostId: interaction.user.id,
      mode,
      timeText,
      slots: interaction.options.getInteger('slot') ?? DEFAULT_SLOTS,
    });
    const response = await interaction.reply({ ...renderLobby(lobbyId), withResponse: true });
    lobbyRepo.setMessageId(lobbyId, response.resource.message.id);
  },
};
