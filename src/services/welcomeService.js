// Sambutan dan auto role member baru. Nonaktif kalau pengaturannya kosong.
const { PermissionFlagsBits } = require('discord.js');
const guildSettingsRepo = require('../repositories/guildSettingsRepo');
const logger = require('../lib/logger');
const { checkRoleAction } = require('../lib/permissions');
const { safeText } = require('../lib/replies');

const DEFAULT_MESSAGE = 'Selamat datang {user} di {server}! Ketik `/help` buat lihat apa aja yang bisa aku bantu. 🎮';

// Role otomatis diberikan ke siapa pun yang masuk, jadi tidak boleh punya izin moderasi.
const DANGEROUS_PERMISSIONS = [
  'Administrator',
  'ManageGuild',
  'ManageRoles',
  'ManageChannels',
  'ManageMessages',
  'ManageThreads',
  'ManageNicknames',
  'ManageWebhooks',
  'ManageEvents',
  'ManageGuildExpressions',
  'KickMembers',
  'BanMembers',
  'ModerateMembers',
  'MentionEveryone',
  'ViewAuditLog',
  'MoveMembers',
  'MuteMembers',
  'DeafenMembers',
  'PinMessages',
  'BypassSlowmode',
];

// executor = admin yang mengatur, atau Z bot sendiri saat member baru masuk.
function checkAutoRole(executor, role) {
  const check = checkRoleAction(executor, role);
  if (!check.ok) return check;
  if (!role.guild.members.me.permissions.has(PermissionFlagsBits.ManageRoles)) {
    return { ok: false, reason: 'Z bot belum punya izin Manage Roles.' };
  }
  if (DANGEROUS_PERMISSIONS.some((name) => role.permissions.has(PermissionFlagsBits[name], false))) {
    return { ok: false, reason: 'Role itu punya izin moderasi/admin, bahaya kalau dikasih otomatis.' };
  }
  return check;
}

function renderMessage(template, member) {
  const values = {
    '{user}': `<@${member.id}>`,
    '{server}': safeText(member.guild.name),
    '{jumlah}': String(member.guild.memberCount),
  };
  return (template || DEFAULT_MESSAGE).replace(/\{user\}|\{server\}|\{jumlah\}/g, (key) => values[key]).slice(0, 2000);
}

async function sendWelcome(member, settings) {
  if (!settings.welcome_channel_id) return;
  try {
    const channel = await member.guild.channels.fetch(settings.welcome_channel_id);
    await channel.send({
      content: renderMessage(settings.welcome_message, member),
      allowedMentions: { users: [member.id] },
    });
  } catch (error) {
    logger.warn(`Gagal mengirim sambutan untuk ${member.id}. Cek channel dan izin Z bot.`, error);
  }
}

async function giveAutoRole(member, settings) {
  if (!settings.auto_role_id) return;
  try {
    const role = await member.guild.roles.fetch(settings.auto_role_id);
    if (!role) return logger.warn('Auto role sudah dihapus. Atur ulang lewat /setup autorole.');
    const check = checkAutoRole(member.guild.members.me, role);
    if (!check.ok) return logger.warn(`Auto role tidak diberikan: ${check.reason}`);
    await member.roles.add(role, 'Auto role member baru via Z bot');
  } catch (error) {
    logger.warn(`Gagal memberi auto role ke ${member.id}`, error);
  }
}

async function welcome(member) {
  // Bot ditambahkan admin, bukan member baru yang perlu disambut atau diberi role.
  if (member.user.bot) return;
  const settings = guildSettingsRepo.get(member.guild.id);
  // Member yang belum menyetujui aturan server baru dapat role setelah lolos (guildMemberUpdate).
  if (!member.pending) await giveAutoRole(member, settings);
  await sendWelcome(member, settings);
}

async function passedScreening(oldMember, newMember) {
  if (!oldMember.pending || newMember.pending || newMember.user.bot) return;
  await giveAutoRole(newMember, guildSettingsRepo.get(newMember.guild.id));
}

module.exports = { welcome, passedScreening, checkAutoRole, renderMessage, DEFAULT_MESSAGE };
