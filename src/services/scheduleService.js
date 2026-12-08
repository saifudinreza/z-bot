// Jadwal mabar rutin. Dipanggil oleh tick yang sama dengan pengingat "Nanti".
const { RESTJSONErrorCodes } = require('discord.js');
const scheduleRepo = require('../repositories/scheduleRepo');
const squadRepo = require('../repositories/squadRepo');
const lobbyRepo = require('../repositories/lobbyRepo');
const guildSettingsRepo = require('../repositories/guildSettingsRepo');
const dmSettingsRepo = require('../repositories/dmSettingsRepo');
const { renderLobby } = require('./lobbyService');
const logger = require('../lib/logger');
const { mention } = require('../lib/text');
const { safeText } = require('../lib/replies');
const { wibParts } = require('../lib/wib');

const DAYS = {
  'malam-jumat': { label: 'Malam Jumat', weekday: 4 },
  'malam-sabtu': { label: 'Malam Sabtu', weekday: 5 },
  'malam-minggu': { label: 'Malam Minggu', weekday: 6 },
};
const MAX_PER_USER = 3;
const MIN_SLOTS = 5;
const MAX_SLOTS = 10;
// Kalau bot sempat mati/restart tepat di jamnya, pengumuman masih dikirim selama jeda ini.
const GRACE_MINUTES = 10;
const DAY_MINUTES = 24 * 60;
// "Malam Minggu jam 00:30" artinya Minggu dini hari, bukan Sabtu dini hari.
const NIGHT_ENDS_AT = 5 * 60;

// "20:00", "20.00", atau "7:30" menjadi "HH:MM". null kalau tidak valid.
function parseTime(text) {
  const match = /^([01]?\d|2[0-3])[:.]([0-5]\d)$/.exec(text.trim());
  return match ? `${match[1].padStart(2, '0')}:${match[2]}` : null;
}

const toMinutes = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));

const dayLabel = (days) =>
  days
    .split(',')
    .map((day) => Object.values(DAYS).find((d) => d.weekday === Number(day))?.label ?? day)
    .join(', ');

// Tanggal WIB kemunculan jadwal yang sedang jatuh tempo, null kalau belum/sudah lewat.
function dueDate(schedule, now) {
  const start = toMinutes(schedule.time);
  const late = (wibParts(now).minutes - start + DAY_MINUTES) % DAY_MINUTES;
  if (late >= GRACE_MINUTES) return null;
  // Mundur ke saat seharusnya jalan: jadwal 23:55 yang baru terkirim 00:01 tetap milik hari kemarin.
  const { date, weekday } = wibParts(now - late * 60_000);
  const night = start < NIGHT_ENDS_AT ? (weekday + 6) % 7 : weekday;
  return schedule.days.split(',').map(Number).includes(night) ? date : null;
}

function create({ guildId, channelId, creatorId, day, time, mode, squadId, message }, now = Date.now()) {
  const schedule = { days: String(DAYS[day].weekday), time };
  return scheduleRepo.create(
    {
      ...schedule,
      guildId,
      channelId,
      creatorId,
      mode,
      squadId,
      message,
      // Dibuat tepat setelah jamnya lewat: jangan langsung diumumkan hari ini.
      lastRunDate: dueDate(schedule, now),
    },
    MAX_PER_USER,
  );
}

async function announce(client, schedule) {
  const guild = await client.guilds.fetch(schedule.guild_id);
  // Pembuatnya sudah keluar (atau di-ban): jadwalnya jangan terus mem-ping orang.
  try {
    await guild.members.fetch({ user: schedule.creator_id, force: true });
  } catch (error) {
    if (error.code !== RESTJSONErrorCodes.UnknownMember) throw error;
    return scheduleRepo.deactivate(schedule.id);
  }

  const override = guildSettingsRepo.get(schedule.guild_id).schedule_channel_id;
  const channelId = override ?? schedule.channel_id;
  let channel;
  try {
    channel = await client.channels.fetch(channelId);
  } catch (error) {
    // Channel override yang hilang masih bisa diperbaiki admin lewat /setup, jadi jadwalnya dibiarkan.
    if (override || error.code !== RESTJSONErrorCodes.UnknownChannel) throw error;
    return scheduleRepo.deactivate(schedule.id);
  }
  // Mention rutin tanpa henti, jadi /dm off juga dipakai sebagai cara berhenti di-mention.
  const members = schedule.squad_id ? squadRepo.listMembers(schedule.squad_id) : [];
  const squad = members.filter((userId) => dmSettingsRepo.isDmEnabled(userId));

  const lines = [
    `⏰ Waktunya mabar **${schedule.mode}**! ${squad.length > 0 ? `${squad.map(mention).join(' ')}, ` : ''}gas?`,
  ];
  if (schedule.message) lines.push(`💬 ${safeText(schedule.message)}`);

  const lobbyId = lobbyRepo.create({
    guildId: schedule.guild_id,
    channelId,
    hostId: schedule.creator_id,
    mode: schedule.mode,
    timeText: schedule.time,
    // +1 untuk host.
    slots: Math.min(MAX_SLOTS, Math.max(MIN_SLOTS, members.length + 1)),
  });
  try {
    const sent = await channel.send({
      content: lines.join('\n'),
      ...renderLobby(lobbyId),
      allowedMentions: { users: squad },
    });
    lobbyRepo.setMessageId(lobbyId, sent.id);
  } catch (error) {
    lobbyRepo.delete(lobbyId);
    throw error;
  }
}

async function runDue(client, now = Date.now(), shouldStop = () => false) {
  for (const schedule of scheduleRepo.listActive()) {
    // Bot sedang dimatikan: jangan klaim yang baru.
    if (shouldStop()) break;
    // Diklaim SEBELUM dikirim, supaya tidak terkirim dua kali.
    const date = dueDate(schedule, now);
    if (!date || !scheduleRepo.claimRun(schedule.id, date)) continue;
    try {
      await announce(client, schedule);
    } catch (error) {
      logger.warn(`Gagal mengumumkan jadwal mabar #${schedule.id}. Cek channel dan izin Z bot.`, error);
    }
  }
}

module.exports = { DAYS, MAX_PER_USER, parseTime, dayLabel, dueDate, create, runDue };
