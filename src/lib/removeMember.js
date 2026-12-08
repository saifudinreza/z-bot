const { askConfirmation } = require('./confirm');
const logger = require('./logger');
const { logAction } = require('./modLog');
const { auditReason, checkMemberAction, fetchMember } = require('./permissions');
const { refuse, safeText, NO_PERMISSION } = require('./replies');

const VERBS = {
  kick: { done: 'di-kick', emoji: '👢' },
  ban: { done: 'di-ban', emoji: '🔨' },
};

// Mengembalikan alasan penolakan, atau null kalau aksi boleh dilakukan.
async function blockReason(interaction, user, { action, permission, isBanned }) {
  const { guild } = interaction;
  // Diambil ulang: izin dan role pelaku bisa berubah selagi menunggu konfirmasi.
  const executor = await fetchMember(guild, interaction.user.id);
  if (!executor?.permissions.has(permission)) return { reason: NO_PERMISSION };

  const target = await fetchMember(guild, user.id);
  if (action === 'ban' && (await isBanned(guild, user.id))) return { reason: 'Dia udah di-ban.' };

  if (target) {
    const check = checkMemberAction(executor, target, action);
    return check.ok ? { target } : { reason: check.reason };
  }

  if (action === 'kick') return { reason: 'Dia nggak ada di server.' };
  // Pre-ban: tidak ada role untuk dibandingkan.
  if (user.id === executor.id) return { reason: 'Nggak bisa ke diri sendiri.' };
  if (user.id === interaction.client.user.id) return { reason: 'Aku nggak bisa ngatur diriku sendiri.' };
  if (!guild.members.me.permissions.has(permission)) return { reason: 'Z bot belum punya izin untuk itu. Cek role Z bot.' };
  return { target: null };
}

// Alur bersama kick dan ban: cek, konfirmasi, cek ulang, DM, aksi, log.
async function removeMember(interaction, user, { action, permission, reason, perform, isBanned, details = [] }) {
  const rules = { action, permission, isBanned };
  const first = await blockReason(interaction, user, rules);
  if (first.reason) return refuse(interaction, first.reason);

  const { done, emoji } = VERBS[action];
  const name = `**${safeText(user.username)}**`;
  const reasonText = reason ? safeText(reason) : '-';
  const confirmed = await askConfirmation(interaction, `Yakin mau ${action} ${name}? Alasan: ${reasonText}`);
  if (!confirmed) return;

  const second = await blockReason(interaction, user, rules);
  if (second.reason) return refuse(interaction, second.reason);

  // DM harus sebelum aksi: setelah keluar, tidak ada server bersama lagi.
  let dmFailed = false;
  let dmSent = false;
  if (second.target) {
    try {
      await user.send(`Kamu ${done} dari **${safeText(interaction.guild.name)}**. Alasan: ${reasonText}`);
      dmSent = true;
    } catch (error) {
      dmFailed = true;
      logger.debug(`DM ke ${user.id} gagal: ${error.message}`);
    }
  }

  try {
    await perform(auditReason(interaction.user, reason));
  } catch (error) {
    logger.error(`Gagal ${action} ${user.id}`, error);
    if (dmSent) {
      await user
        .send(`Ralat: kamu batal ${done}.`)
        .catch((dmError) => logger.warn('Gagal mengirim DM ralat', dmError));
    }
    return refuse(interaction, `Gagal ${action} ${name}. Cek izin dan posisi role Z bot.`);
  }

  await logAction(interaction.client, {
    action,
    executor: interaction.user,
    target: user,
    reason,
    details: dmFailed ? [...details, { name: 'Catatan', value: 'DM gagal terkirim' }] : details,
  });
  await interaction.editReply(`${emoji} ${name} sudah ${done}.`);
  // Aksinya sudah berhasil, jadi pengumuman yang gagal tidak boleh terlihat sebagai error.
  await interaction
    .followUp(`${emoji} ${name} sudah ${done}.`)
    .catch((error) => logger.warn('Gagal mengirim pengumuman', error));
}

module.exports = { removeMember };
