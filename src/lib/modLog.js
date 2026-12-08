const { Colors, EmbedBuilder } = require('discord.js');
const config = require('../config');
const logger = require('./logger');
const { safeText } = require('./replies');

const ACTIONS = {
  ban: { title: '🔨 Ban', color: Colors.Red },
  kick: { title: '👢 Kick', color: Colors.Orange },
  timeout: { title: '⏱️ Timeout', color: Colors.Orange },
  untimeout: { title: '⏱️ Timeout dilepas', color: Colors.Green },
  unban: { title: '✅ Unban', color: Colors.Green },
  roleAdd: { title: '🏷️ Role ditambah', color: Colors.Blue },
  roleRemove: { title: '🏷️ Role dihapus', color: Colors.Blue },
  nick: { title: '✏️ Nickname', color: Colors.Blue },
  invite: { title: '🔗 Invite dibuat', color: Colors.Blue },
};

let warned = false;

// Cukup sekali, supaya console tidak penuh peringatan yang sama.
function warnOnce(message, error) {
  if (warned) return;
  warned = true;
  logger.warn(message, error);
}

// Dipanggil setelah aksi berhasil. Tidak pernah melempar error:
// gagal mencatat tidak boleh membuat aksinya terlihat gagal.
async function logAction(client, { action, executor, target, reason, details = [] }) {
  try {
    const { title, color } = ACTIONS[action];
    logger.info(`${title} oleh ${executor.id}${target ? ` ke ${target.id}` : ''}`);

    if (!config.logChannelId) return warnOnce('LOG_CHANNEL_ID kosong, aksi hanya dicatat di console.');

    const fields = [];
    if (target) fields.push({ name: 'Target', value: `<@${target.id}> (${target.id})` });
    fields.push({ name: 'Oleh', value: `<@${executor.id}>` });
    fields.push({ name: 'Alasan', value: reason ? safeText(reason) : '-' });
    fields.push(...details);

    const embed = new EmbedBuilder()
      .setTitle(title)
      .setColor(color)
      .addFields(fields.map((f) => ({ name: f.name, value: String(f.value).slice(0, 1024) })))
      .setTimestamp();

    const channel = await client.channels.fetch(config.logChannelId);
    await channel.send({ embeds: [embed] });
  } catch (error) {
    warnOnce('Gagal mengirim ke channel log. Cek LOG_CHANNEL_ID dan izin Z bot.', error);
  }
}

module.exports = { logAction };
