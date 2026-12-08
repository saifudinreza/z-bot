const { PermissionFlagsBits } = require('discord.js');

const sendFlag = (channel) =>
  channel.isThread?.() ? PermissionFlagsBits.SendMessagesInThreads : PermissionFlagsBits.SendMessages;

const canSend = (channel, member) =>
  channel.permissionsFor(member)?.has([PermissionFlagsBits.ViewChannel, sendFlag(channel)]) ?? false;

// Pesan error kalau Z bot tidak bisa mengirim embed ke channel itu, null kalau bisa.
function missingSendPermission(channel) {
  const me = channel.guild.members.me;
  if (canSend(channel, me) && channel.permissionsFor(me).has(PermissionFlagsBits.EmbedLinks)) return null;
  return `Z bot belum bisa kirim pesan di ${channel}. Cek izin View Channel, Send Messages, dan Embed Links.`;
}

module.exports = { canSend, missingSendPermission };
