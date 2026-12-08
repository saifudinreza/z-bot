const { PermissionFlagsBits, RESTJSONErrorCodes } = require('discord.js');

const allow = { ok: true, reason: '' };
const deny = (reason) => ({ ok: false, reason });

// Flag bawaan discord.js per aksi, plus izin Z bot yang dibutuhkan.
// `manageable` hanya mengecek hierarki, jadi izin nick dan role dicek terpisah.
const ACTION_RULES = {
  kick: { flag: 'kickable', permission: PermissionFlagsBits.KickMembers },
  ban: { flag: 'bannable', permission: PermissionFlagsBits.BanMembers },
  timeout: { flag: 'moderatable', permission: PermissionFlagsBits.ModerateMembers },
  nick: { flag: 'manageable', permission: PermissionFlagsBits.ManageNicknames },
  role: { flag: 'manageable', permission: PermissionFlagsBits.ManageRoles },
};

const isOwner = (member) => member.id === member.guild.ownerId;

function checkMemberAction(executor, target, action) {
  const me = target.guild.members.me;
  if (target.id === executor.id) return deny('Nggak bisa ke diri sendiri.');
  if (target.id === me.id) return deny('Aku nggak bisa ngatur diriku sendiri.');
  if (isOwner(target)) return deny('Pemilik server nggak bisa diatur.');
  if (!isOwner(executor) && target.roles.highest.comparePositionTo(executor.roles.highest) >= 0) {
    return deny('Role dia setara atau lebih tinggi dari kamu.');
  }
  if (target.roles.highest.comparePositionTo(me.roles.highest) >= 0) {
    return deny('Role dia lebih tinggi dari role Z bot. Naikkan role Z bot di Server Settings.');
  }

  const rule = ACTION_RULES[action];
  if (!rule) throw new Error(`Aksi tidak dikenal: ${action}`);
  if (!me.permissions.has(rule.permission)) return deny('Z bot belum punya izin untuk itu. Cek role Z bot.');
  if (action === 'timeout' && target.permissions.has(PermissionFlagsBits.Administrator)) {
    return deny('Dia punya izin Administrator, jadi nggak bisa di-timeout.');
  }
  if (!target[rule.flag]) return deny('Discord nggak ngizinin Z bot ngatur dia.');
  return allow;
}

function checkRoleAction(executor, role) {
  const me = role.guild.members.me;
  if (role.id === role.guild.id) return deny('Role @everyone nggak bisa diatur.');
  if (role.managed) return deny('Role itu dikelola integrasi/bot, nggak bisa dikasih manual.');
  if (role.comparePositionTo(me.roles.highest) >= 0) {
    return deny('Role itu setara atau lebih tinggi dari role Z bot.');
  }
  if (!isOwner(executor) && role.comparePositionTo(executor.roles.highest) >= 0) {
    return deny('Role itu setara atau lebih tinggi dari role kamu.');
  }
  return allow;
}

// Cek ulang di kode: izin command bisa diubah lewat Server Settings -> Integrations.
// Sengaja izin level server. `interaction.memberPermissions` ikut menghitung overwrite channel,
// jadi "Manage Permissions" di satu channel akan terbaca sebagai ManageRoles.
const hasPermission = (interaction, flag) => interaction.member?.permissions?.has?.(flag) ?? false;

// Selalu ambil data terbaru. null kalau orangnya tidak ada di server.
async function fetchMember(guild, userId) {
  try {
    return await guild.members.fetch({ user: userId, force: true });
  } catch (error) {
    if (error.code === RESTJSONErrorCodes.UnknownMember) return null;
    throw error;
  }
}

// Alasan untuk Audit Log Discord, supaya admin aslinya terlihat. Batas Discord 512.
function auditReason(user, reason) {
  return `oleh ${user.username} via Z bot${reason ? `: ${reason}` : ''}`.slice(0, 512);
}

module.exports = { checkMemberAction, checkRoleAction, hasPermission, fetchMember, auditReason };
