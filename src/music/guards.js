// Semua aturan "boleh pakai musik atau nggak". Fungsinya murni dan mengembalikan { ok, reason }.
const { PermissionFlagsBits } = require('discord.js');
const { UserError } = require('../lib/userError');
const { getPlayer } = require('./player');

const OK = { ok: true, reason: '' };
const deny = (reason) => ({ ok: false, reason });

function sameChannel(member) {
  const userChannel = member.voice.channel;
  if (!userChannel) return deny('Masuk voice channel dulu ya.');

  const botChannel = member.guild.members.me.voice.channel;
  if (botChannel && botChannel.id !== userChannel.id) {
    return deny(`Aku lagi dipakai di **${botChannel.name}**. Gabung ke sana dulu.`);
  }
  return OK;
}

// Untuk /play.
function canJoin(member) {
  const check = sameChannel(member);
  if (!check.ok) return check;

  const channel = member.voice.channel;
  const me = member.guild.members.me;
  const permissions = channel.permissionsFor(me);
  const needed = [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.Connect, PermissionFlagsBits.Speak];
  if (!permissions?.has(needed)) return deny('Aku nggak punya izin masuk atau ngomong di channel itu.');

  const alreadyThere = me.voice.channelId === channel.id;
  if (!alreadyThere && channel.full && !permissions.has(PermissionFlagsBits.MoveMembers)) {
    return deny('Voice channel-nya penuh.');
  }
  return OK;
}

// Untuk /leave: selama ada lagu, hanya yang satu channel. Kalau Zare nganggur, siapa saja boleh.
function canLeave(member) {
  return getPlayer()?.nodes.get(member.guild.id)?.currentTrack ? sameChannel(member) : OK;
}

// Untuk command kontrol dan tombol musik.
function canControl(member) {
  if (!getPlayer()?.nodes.get(member.guild.id)?.currentTrack) return deny('Nggak ada lagu yang lagi diputar.');
  return sameChannel(member);
}

function assertAllowed({ ok, reason }) {
  if (!ok) throw new UserError(reason);
}

module.exports = { canJoin, canControl, canLeave, assertAllowed };
