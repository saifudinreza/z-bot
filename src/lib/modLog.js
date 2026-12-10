const { Colors, EmbedBuilder } = require('discord.js');
const config = require('../config');
const guildSettingsRepo = require('../repositories/guildSettingsRepo');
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

const warned = new Set();

// Cukup sekali per server, supaya console tidak penuh peringatan yang sama.
function warnOnce(guildId, message, error) {
  if (warned.has(guildId)) return;
  warned.add(guildId);
  logger.warn(message, error);
}

// Channel log server ini: dari /setup log, atau LOG_CHANNEL_ID kalau channel itu milik server ini.
async function findLogChannel(client, guildId) {
  const id = guildSettingsRepo.get(guildId).log_channel_id;
  if (id) return client.channels.fetch(id);
  if (!config.logChannelId) return null;
  const channel = await client.channels.fetch(config.logChannelId).catch(() => null);
  return channel?.guildId === guildId ? channel : null;
}

// Dipanggil setelah aksi berhasil. Tidak pernah melempar error:
// gagal mencatat tidak boleh membuat aksinya terlihat gagal.
async function logAction(interaction, { action, executor, target, reason, details = [] }) {
  try {
    const { title, color } = ACTIONS[action];
    logger.info(`${title} oleh ${executor.id}${target ? ` ke ${target.id}` : ''}`);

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

    const channel = await findLogChannel(interaction.client, interaction.guildId);
    if (!channel) return warnOnce(interaction.guildId, `Server ${interaction.guildId} belum punya channel log (/setup log).`);
    await channel.send({ embeds: [embed] });
  } catch (error) {
    warnOnce(interaction.guildId, 'Gagal mengirim ke channel log. Cek /setup log dan izin Vexa.', error);
  }
}

module.exports = { logAction };
