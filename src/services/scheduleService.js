// Jadwal mabar rutin. Dipanggil oleh tick yang sama dengan pengingat "Nanti".
const { RESTJSONErrorCodes } = require('discord.js');
const scheduleRepo = require('../repositories/scheduleRepo');
const squadRepo = require('../repositories/squadRepo');
const lobbyRepo = require('../repositories/lobbyRepo');
const guildSettingsRepo = require('../repositories/guildSettingsRepo');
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
const SLOTS = 5;
// Kalau bot sempat mati/restart tepat di jamnya, pengumuman masih dikirim selama jeda ini.
const GRACE_MINUTES = 10;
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

function isDue(schedule, now) {
  const { weekday, minutes } = wibParts(now);
  const start = toMinutes(schedule.time);
  if (minutes < start || minutes - start >= GRACE_MINUTES) return false;
  const night = start < NIGHT_ENDS_AT ? (weekday + 6) % 7 : weekday;
  return schedule.days.split(',').map(Number).includes(night);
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
      lastRunDate: isDue(schedule, now) ? wibParts(now).date : null,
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

  const channelId = guildSettingsRepo.get(schedule.guild_id).schedule_channel_id ?? schedule.channel_id;
  const channel = await client.channels.fetch(channelId);
  const squad = schedule.squad_id ? squadRepo.listMembers(schedule.squad_id) : [];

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
    slots: SLOTS,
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

async function runDue(client, now = Date.now()) {
  const { date } = wibParts(now);
  for (const schedule of scheduleRepo.listActive()) {
    // Diklaim SEBELUM dikirim, supaya tidak terkirim dua kali.
    if (!isDue(schedule, now) || !scheduleRepo.claimRun(schedule.id, date)) continue;
    try {
      await announce(client, schedule);
    } catch (error) {
      logger.warn(`Gagal mengumumkan jadwal mabar #${schedule.id}. Cek channel dan izin Zare.`, error);
    }
  }
}

module.exports = { DAYS, MAX_PER_USER, parseTime, dayLabel, isDue, create, runDue };
