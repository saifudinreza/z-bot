// Inti ajakan mabar. Dipakai /ajak, /squad ajak, tombol DM, dan nanti perintah suara (Fase 6).
const { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, RESTJSONErrorCodes } = require('discord.js');
const inviteRepo = require('../repositories/inviteRepo');
const dmSettingsRepo = require('../repositories/dmSettingsRepo');
const logger = require('../lib/logger');
const { DEFAULT_TIME } = require('../lib/inviteOptions');
const { mention } = require('../lib/text');
const { safeText } = require('../lib/replies');
const { queueDm } = require('../lib/dmQueue');

const MAX_TARGETS = 10;
const COOLDOWN_MS = 10 * 60 * 1000;
// Batas per pengajak dalam jendela cooldown, supaya satu orang tidak bisa DM seisi server.
const INVITER_QUOTA = 20;
const EXPIRY_MS = 3 * 60 * 60 * 1000;
const COLOR = 0x5865f2;

const STATUS = {
  gas: { icon: '✅', label: 'Gas', summary: 'gas' },
  nanti: { icon: '⏰', label: 'Nanti', summary: 'nanti' },
  tidak: { icon: '❌', label: 'Nggak bisa', summary: 'nggak bisa' },
  pending: { icon: '⏳', label: 'Belum jawab', summary: 'belum jawab' },
  dm_closed: { icon: '📵', label: 'DM tertutup', summary: 'DM tertutup' },
  dm_off: { icon: '📵', label: 'DM off', summary: 'DM off' },
  cooldown: { icon: '🕒', label: 'Baru diajak (dilewati)', summary: 'dilewati' },
};
const ANSWER_STYLES = { gas: ButtonStyle.Success, nanti: ButtonStyle.Primary, tidak: ButtonStyle.Danger };
// Status yang tidak dapat DM, jadi diberi tahu lewat mention di channel.
const NEEDS_MENTION = new Set(['dm_closed', 'dm_off']);

// source: 'jawab' untuk DM ajakan, 'ingat' untuk DM pengingat.
function answerRow(source, inviteId, answers) {
  return new ActionRowBuilder().addComponents(
    answers.map((answer) =>
      new ButtonBuilder()
        .setCustomId(`ajak:${source}:${inviteId}:${answer}`)
        .setLabel(STATUS[answer].label)
        .setStyle(ANSWER_STYLES[answer]),
    ),
  );
}

function invitePayload({ inviteId, inviterName, guildName, mode, timeText, message }) {
  const time = timeText === DEFAULT_TIME ? `**${DEFAULT_TIME}**` : `jam **${safeText(timeText)}**`;
  let description = `**${safeText(inviterName)}** ngajak kamu mabar **${mode}** ${time}. Gas?`;
  if (message) description += `\n\n💬 ${safeText(message)}`;

  const embed = new EmbedBuilder()
    .setColor(COLOR)
    .setTitle('🎮 Ajakan Mabar!')
    .setDescription(description)
    .setFooter({ text: `Dari server ${guildName} · Nggak mau diajak lewat DM? Ketik /dm off di server.` });

  return { embeds: [embed], components: [answerRow('jawab', inviteId, ['gas', 'nanti', 'tidak'])] };
}

async function displayName(client, guildId, userId) {
  try {
    const guild = await client.guilds.fetch(guildId);
    return (await guild.members.fetch(userId)).displayName;
  } catch {
    // Sudah keluar server: pakai nama akunnya.
    const user = await client.users.fetch(userId).catch(() => null);
    return user?.displayName ?? 'Seseorang';
  }
}

async function renderRecap(client, inviteId) {
  const invite = inviteRepo.getInvite(inviteId);
  const targets = inviteRepo.getTargets(inviteId);
  const name = await displayName(client, invite.guild_id, invite.inviter_id);

  const lines = targets.map((t) => `${STATUS[t.status].icon} ${mention(t.user_id)} ${STATUS[t.status].label}`);
  const counts = Object.entries(STATUS)
    .map(([status, { summary }]) => [targets.filter((t) => t.status === status).length, summary])
    .filter(([count]) => count > 0)
    .map(([count, summary]) => `${count} ${summary}`);

  const embed = new EmbedBuilder()
    .setColor(COLOR)
    .setTitle(`🎮 Ajakan mabar dari ${safeText(name)}: ${invite.mode}, ${safeText(invite.time_text)}`.slice(0, 256))
    .setDescription(`${lines.join('\n')}\n\n${counts.join(' · ')}`);

  const mentionIds = targets.filter((t) => NEEDS_MENTION.has(t.status)).map((t) => t.user_id);
  const content = mentionIds.length > 0 ? `${mentionIds.map(mention).join(' ')}, kamu diajak mabar nih!` : '';

  return { content, embeds: [embed], mentionIds };
}

// Ajakan yang DM-nya masih dikirim: rekapnya belum waktunya dibuat.
const sending = new Set();
// Antrean per ajakan, supaya dua jawaban bersamaan tidak membuat dua rekap atau saling menimpa.
const recapQueue = new Map();

function queued(inviteId, task) {
  const next = (recapQueue.get(inviteId) ?? Promise.resolve()).then(task);
  const settled = next.catch(() => {});
  recapQueue.set(inviteId, settled);
  settled.then(() => {
    if (recapQueue.get(inviteId) === settled) recapQueue.delete(inviteId);
  });
  return next;
}

// Edit rekap yang ada, atau kirim baru kalau belum ada / sudah dihapus. true kalau berhasil.
function publishRecap(client, inviteId, { ping = false } = {}) {
  return queued(inviteId, async () => {
    const invite = inviteRepo.getInvite(inviteId);
    try {
      const { content, embeds, mentionIds } = await renderRecap(client, inviteId);
      const channel = await client.channels.fetch(invite.channel_id);

      if (invite.recap_message_id) {
        try {
          await channel.messages.edit(invite.recap_message_id, { content, embeds, allowedMentions: { parse: [] } });
          return true;
        } catch (error) {
          if (error.code !== RESTJSONErrorCodes.UnknownMessage) throw error;
        }
      }

      // Hanya kiriman pertama yang mem-ping, dan hanya user yang tidak dapat DM.
      const allowedMentions = ping ? { users: mentionIds } : { parse: [] };
      const sent = await channel.send({ content, embeds, allowedMentions });
      inviteRepo.setRecapMessageId(inviteId, sent.id);
      return true;
    } catch (error) {
      logger.warn(`Gagal mengirim rekap ajakan #${inviteId}`, error);
      return false;
    }
  });
}

// Dipanggil saat ada jawaban baru.
async function refreshRecap(client, inviteId) {
  if (sending.has(inviteId)) return;
  await publishRecap(client, inviteId);
}

// Bersihkan target: tanpa duplikat, diri sendiri, bot, dan yang bukan member server ini.
async function resolveTargets(guild, inviterId, targetIds) {
  const members = [];
  const notMember = [];
  for (const id of new Set(targetIds)) {
    if (id === inviterId) continue;
    try {
      const member = await guild.members.fetch(id);
      if (!member.user.bot) members.push(member);
    } catch (error) {
      const unknown = [RESTJSONErrorCodes.UnknownMember, RESTJSONErrorCodes.UnknownUser];
      if (!unknown.includes(error.code)) throw error;
      notMember.push(id);
    }
  }
  return { members, notMember };
}

async function sendInvites({ guild, channel, inviter, targetIds, mode, timeText, message }) {
  const { members, notMember } = await resolveTargets(guild, inviter.id, targetIds);
  if (members.length === 0) {
    return { ok: false, notMember, reason: 'Nggak ada yang bisa diajak. Tag member server ini (bukan bot atau diri sendiri).' };
  }
  if (members.length > MAX_TARGETS) {
    return { ok: false, notMember, reason: `Maksimal ${MAX_TARGETS} orang per ajakan.` };
  }

  const now = Date.now();
  const created = inviteRepo.createInvite(
    {
      guildId: guild.id,
      channelId: channel.id,
      inviterId: inviter.id,
      mode,
      timeText,
      message,
      createdAt: now,
      expiresAt: now + EXPIRY_MS,
    },
    members.map((member) => ({
      userId: member.id,
      status: dmSettingsRepo.isDmEnabled(member.id) ? 'pending' : 'dm_off',
    })),
    { cooldownMs: COOLDOWN_MS, quota: INVITER_QUOTA },
  );
  if (!created) {
    return { ok: false, notMember, reason: `Kebanyakan ngajak nih. Maksimal ${INVITER_QUOTA} orang per 10 menit.` };
  }

  const { inviteId, entries } = created;
  const payload = invitePayload({
    inviteId,
    inviterName: inviter.displayName,
    guildName: guild.name,
    mode,
    timeText,
    message,
  });

  const results = [];
  sending.add(inviteId);
  try {
    for (const [i, member] of members.entries()) {
      let { status } = entries[i];
      if (status === 'pending') {
        try {
          const dm = await queueDm(() => member.send(payload));
          // Hanya simpan ID pesan: target bisa saja sudah menjawab duluan.
          inviteRepo.updateTargetStatus(inviteId, member.id, inviteRepo.getTarget(inviteId, member.id).status, dm.id);
        } catch (error) {
          if (error.code !== RESTJSONErrorCodes.CannotSendMessagesToThisUser) {
            logger.error(`Gagal DM user ${member.id}`, error);
          }
          status = 'dm_closed';
          inviteRepo.updateTargetStatus(inviteId, member.id, status);
        }
      }
      results.push({ userId: member.id, status });
    }
  } finally {
    sending.delete(inviteId);
  }

  const recapPosted = await publishRecap(guild.client, inviteId, { ping: true });
  return { ok: true, inviteId, results, notMember, recapPosted };
}

// Dipanggil saat bot ready: bereskan ajakan yang terputus karena restart.
// Target yang belum sempat di-DM di-mention di channel sebagai gantinya.
async function recoverInterrupted(client) {
  for (const inviteId of inviteRepo.getIdsWithoutRecap(Date.now())) {
    if (sending.has(inviteId)) continue;
    inviteRepo.closeUnsentTargets(inviteId);
    await publishRecap(client, inviteId, { ping: true });
  }
}

// Ringkasan untuk balasan ephemeral ke pengajak.
function summarize({ results, recapPosted }) {
  const count = (...statuses) => results.filter((r) => statuses.includes(r.status)).length;
  const sent = count('pending');
  const mentioned = count('dm_closed', 'dm_off');
  const skipped = count('cooldown');

  const parts = [`Ajakan terkirim ke ${sent} orang.`];
  if (mentioned > 0) {
    parts.push(
      `${mentioned} orang nggak bisa di-DM (DM tertutup/off)${recapPosted ? ', sudah di-mention di channel' : ''}.`,
    );
  }
  if (skipped > 0) parts.push(`${skipped} orang dilewati karena baru diajak kurang dari 10 menit lalu.`);
  if (!recapPosted) parts.push('Rekap gagal dikirim ke channel ini, cek izin Z bot ya.');
  return parts.join(' ');
}

module.exports = {
  sendInvites,
  summarize,
  renderRecap,
  refreshRecap,
  recoverInterrupted,
  answerRow,
  displayName,
  STATUS,
};
