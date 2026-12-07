// Spike 6.0: buktikan Zare bisa mendengar. Matikan bot utama dulu, lalu:
//   node scripts/spike-dengar.js <ID voice channel>
// Semua transkrip dicetak ke console (khusus uji coba), jadi pakai bersama orang yang tahu.
const { Client, Events, GatewayIntentBits } = require('discord.js');
const { joinVoiceChannel } = require('discord-player');
const config = require('../src/config');
const logger = require('../src/lib/logger');
const { attachReceiver, listen } = require('../src/voice/receiver');
const { toWav } = require('../src/voice/audio');
const { transcribe } = require('../src/voice/stt');
const { parseIntent } = require('../src/voice/intentParser');

const channelId = process.argv[2];
if (!channelId || !config.sttApiKey) {
  logger.error('Pakai: node scripts/spike-dengar.js <ID voice channel>, dan isi STT_API_KEY di .env');
  process.exit(1);
}

const client = new Client({ intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildVoiceStates] });

client.once(Events.ClientReady, async () => {
  const channel = await client.channels.fetch(channelId);
  const connection = joinVoiceChannel({
    guildId: channel.guild.id,
    channelId,
    adapterCreator: channel.guild.voiceAdapterCreator,
    selfDeaf: false,
    group: client.user.id,
  });
  connection.on('stateChange', (_old, state) => logger.info(`Koneksi voice: ${state.status}`));
  await channel.send('🔴 Uji coba: Zare sedang mendengarkan, ucapan ditranskrip oleh Groq dan dicetak ke console.');

  const receiver = attachReceiver(connection);
  listen(receiver, {
    shouldCapture: () => true,
    onUtterance: async ({ userId, pcm, seconds }) => {
      const startedAt = Date.now();
      try {
        const { text } = await transcribe(toWav(pcm), { apiKey: config.sttApiKey });
        const command = parseIntent(text);
        logger.info(
          `user ${userId} | ${seconds.toFixed(1)} dtk audio | STT ${Date.now() - startedAt} ms | "${text}" -> ${command?.intent ?? 'diabaikan'}`,
        );
      } catch (error) {
        logger.error('Transkrip gagal', error);
      }
    },
  });
  logger.info('Siap. Ucapkan "Zare, skip". Ctrl+C untuk berhenti.');
});

client.login(config.token);
