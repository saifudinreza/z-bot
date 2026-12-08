// Balasan saat Z bot di-tag. Discord tetap memberi isi pesan yang men-tag bot,
// jadi Message Content Intent tidak perlu dinyalakan dan pesan lain tidak terbaca.
const { Events } = require('discord.js');
const aiService = require('../services/aiService');

module.exports = {
  name: Events.MessageCreate,
  async execute(message) {
    const me = message.client.user;
    // Hanya tag langsung (atau reply ke Z bot), bukan @everyone atau tag role.
    if (message.author.bot || !message.inGuild() || !message.mentions.users.has(me.id)) return;

    const question = message.content
      .replace(new RegExp(`<@!?${me.id}>`, 'g'), '')
      .replace(/<@!?(\d+)>/g, (raw, id) => `@${message.mentions.members?.get(id)?.displayName ?? 'seseorang'}`)
      .trim();
    const options = { allowedMentions: { parse: [], repliedUser: true } };
    if (!question) return message.reply({ content: 'Yo! Mau ngobrol apa? Tag aku sambil tulis pertanyaannya.', ...options });

    // Indikator "sedang mengetik" cuma pemanis, gagal pun tidak masalah.
    await message.channel.sendTyping().catch(() => {});
    const answer = await aiService.ask({
      userId: message.author.id,
      name: message.member?.displayName ?? message.author.username,
      channelId: message.channelId,
      question,
    });
    await message.reply({ content: answer, ...options });
  },
};
