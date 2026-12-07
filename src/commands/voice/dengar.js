const { ChannelType, MessageFlags, SlashCommandBuilder } = require('discord.js');
const config = require('../../config');
const voiceSession = require('../../voice/session');
const voiceRepo = require('../../repositories/voiceRepo');
const { assertAllowed, canJoin } = require('../../music/guards');
const { UserError } = require('../../lib/userError');

const data = new SlashCommandBuilder()
  .setName('dengar')
  .setDescription('Perintah suara: bilang "Zare, skip" di voice')
  .addSubcommand((sub) => sub.setName('on').setDescription('Zare mulai mendengarkan di voice channel kamu'))
  .addSubcommand((sub) => sub.setName('off').setDescription('Zare berhenti mendengarkan'))
  .addSubcommand((sub) => sub.setName('abaikan-aku').setDescription('Suara kamu tidak pernah diproses Zare'))
  .addSubcommand((sub) => sub.setName('dengar-aku').setDescription('Batalkan abaikan-aku'));

const ephemeral = (interaction, content) => interaction.reply({ content, flags: MessageFlags.Ephemeral });

async function turnOn(interaction) {
  if (!config.sttApiKey) throw new UserError('Fitur suara belum dikonfigurasi.');
  assertAllowed(canJoin(interaction.member));
  const { channel } = interaction.member.voice;
  if (channel.type !== ChannelType.GuildVoice) throw new UserError('Cuma bisa di voice channel biasa, bukan stage.');

  await interaction.deferReply();
  await voiceSession.start({ channel, apiKey: config.sttApiKey });
  await interaction.editReply(
    voiceSession.isListening(interaction.guildId)
      ? `🔴 **Zare sedang mendengarkan** di <#${channel.id}>. Detailnya ada di chat voice channel itu.`
      : 'Mode dengar batal dinyalakan.',
  );
}

async function turnOff(interaction) {
  const session = voiceSession.sessions.get(interaction.guildId);
  if (!session) return ephemeral(interaction, 'Aku lagi nggak mendengarkan.');
  if (interaction.member.voice.channelId !== session.channel.id) {
    return ephemeral(interaction, `Gabung ke <#${session.channel.id}> dulu buat matiin.`);
  }
  voiceSession.stop(interaction.guildId);
  return interaction.reply('⚪ Zare berhenti mendengarkan.');
}

module.exports = {
  data,

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    if (sub === 'on') return turnOn(interaction);
    if (sub === 'off') return turnOff(interaction);

    const ignored = sub === 'abaikan-aku';
    voiceRepo.setIgnored(interaction.user.id, ignored);
    return ephemeral(
      interaction,
      ignored ? '🙈 Siap, suara kamu nggak akan aku proses.' : '👂 Oke, perintah suara kamu aku dengerin lagi.',
    );
  },
};
