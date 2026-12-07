const path = require('node:path');
const dotenv = require('dotenv');
const { GatewayIntentBits } = require('discord.js');
const logger = require('./lib/logger');

dotenv.config({ path: path.join(__dirname, '..', '.env'), quiet: true });

const REQUIRED = ['DISCORD_TOKEN', 'CLIENT_ID', 'GUILD_ID'];

const missing = REQUIRED.filter((name) => !process.env[name]?.trim());
if (missing.length > 0) {
  // Hanya nama variabel yang dicetak, nilainya tidak pernah.
  for (const name of missing) logger.error(`${name} belum diisi di .env`);
  process.exit(1);
}

module.exports = {
  token: process.env.DISCORD_TOKEN.trim(),
  clientId: process.env.CLIENT_ID.trim(),
  guildId: process.env.GUILD_ID.trim(),
  logChannelId: process.env.LOG_CHANNEL_ID?.trim() || null,
  // Opsional: tanpa ini /dengar dinonaktifkan.
  sttApiKey: process.env.STT_API_KEY?.trim() || null,
  // Tambah intent hanya di fase yang membutuhkannya.
  // GuildMembers dan GuildPresences privileged: harus dinyalakan juga di Developer Portal.
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildPresences,
    GatewayIntentBits.GuildVoiceStates,
  ],
};
