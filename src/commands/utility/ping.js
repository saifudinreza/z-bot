const { SlashCommandBuilder } = require('discord.js');

module.exports = {
  data: new SlashCommandBuilder().setName('ping').setDescription('Cek Z bot hidup atau nggak, plus latency'),

  async execute(interaction) {
    const response = await interaction.reply({ content: 'Ngukur...', withResponse: true });
    const roundtrip = response.resource.message.createdTimestamp - interaction.createdTimestamp;
    const ws = interaction.client.ws.ping;
    const wsText = ws < 0 ? 'belum terukur' : `${Math.round(ws)} ms`;

    await interaction.editReply(`🏓 Pong! Bot: ${roundtrip} ms · WebSocket: ${wsText}`);
  },
};
