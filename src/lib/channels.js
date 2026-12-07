const { PermissionFlagsBits } = require('discord.js');

// Pesan error kalau Zare tidak bisa mengirim embed ke channel itu, null kalau bisa.
function missingSendPermission(channel) {
  const send = channel.isThread?.() ? PermissionFlagsBits.SendMessagesInThreads : PermissionFlagsBits.SendMessages;
  const needed = [PermissionFlagsBits.ViewChannel, send, PermissionFlagsBits.EmbedLinks];
  if (channel.permissionsFor(channel.guild.members.me)?.has(needed)) return null;
  return `Zare belum bisa kirim pesan di ${channel}. Cek izin View Channel, Send Messages, dan Embed Links.`;
}

module.exports = { missingSendPermission };
