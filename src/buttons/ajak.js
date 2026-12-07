// Tombol Gas / Nanti / Nggak bisa di DM. Semua data dari database, jadi tahan restart.
// customId: ajak:<jawab|ingat>:<inviteId>:<gas|nanti|tidak>
const { MessageFlags } = require('discord.js');
const inviteRepo = require('../repositories/inviteRepo');
const inviteService = require('../services/inviteService');
const { REMIND_AFTER_MS } = require('../services/reminderScheduler');

const ANSWERS = new Set(['gas', 'nanti', 'tidak']);

module.exports = {
  prefix: 'ajak',

  async execute(interaction) {
    const [, , rawId, answer] = interaction.customId.split(':');
    const inviteId = Number(rawId);
    const refuse = (content) => interaction.reply({ content, flags: MessageFlags.Ephemeral });

    const invite = Number.isInteger(inviteId) && ANSWERS.has(answer) ? inviteRepo.getInvite(inviteId) : null;
    if (!invite) return refuse('Ajakan ini sudah nggak ada.');
    if (!inviteRepo.getTarget(inviteId, interaction.user.id)) return refuse('Ajakan ini bukan buat kamu.');

    const now = Date.now();
    if (now >= invite.expires_at) {
      return interaction.update({ content: '⌛ Ajakan ini sudah kedaluwarsa.', components: [] });
    }

    inviteRepo.saveAnswer(inviteId, interaction.user.id, answer, {
      now,
      remindAt: answer === 'nanti' ? now + REMIND_AFTER_MS : null,
    });

    // Tombol tetap ada, jadi jawaban masih bisa diganti.
    const { icon, label } = inviteService.STATUS[answer];
    const prompt = interaction.message.content.split('\n\nKamu jawab:')[0];
    await interaction.update({ content: `${prompt}\n\nKamu jawab: ${icon} ${label}`.trim() });

    // Setelah klik dibalas. refreshRecap menangani errornya sendiri.
    await inviteService.refreshRecap(interaction.client, inviteId);
  },
};
