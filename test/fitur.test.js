// Uji pengaturan server, sambutan, jadwal, dan statistik tanpa koneksi ke Discord.
process.env.DB_PATH = ':memory:';
// Nilai palsu supaya test jalan tanpa .env.
for (const name of ['DISCORD_TOKEN', 'CLIENT_ID', 'GUILD_ID']) process.env[name] ||= 'test';
process.env.LOG_CHANNEL_ID ||= '900';

const test = require('node:test');
const assert = require('node:assert/strict');
const { PermissionFlagsBits, PermissionsBitField } = require('discord.js');
const guildSettingsRepo = require('../src/repositories/guildSettingsRepo');
const scheduleRepo = require('../src/repositories/scheduleRepo');
const squadRepo = require('../src/repositories/squadRepo');
const lobbyRepo = require('../src/repositories/lobbyRepo');
const statsRepo = require('../src/repositories/statsRepo');
const inviteRepo = require('../src/repositories/inviteRepo');
const scheduleService = require('../src/services/scheduleService');
const welcomeService = require('../src/services/welcomeService');
const dmSettingsRepo = require('../src/repositories/dmSettingsRepo');
const { periodStart } = require('../src/lib/wib');
const { loadCommands } = require('../src/lib/loader');

const id = (n) => String(100000000000000000n + BigInt(n));
// 2026-12-10 adalah hari Kamis (malam Jumat).
const wib = (text) => Date.parse(`${text}+07:00`);

test('command baru termuat', () => {
  const { commands, skipped } = loadCommands();
  assert.equal(skipped, 0);
  for (const name of ['setup', 'jadwal', 'stats', 'online']) {
    assert.ok(commands.find((c) => c.data.name === name).data.toJSON());
  }
});

test('pengaturan: tersimpan sebagian, kolom asing ditolak', () => {
  const guild = id(1);
  assert.deepEqual(guildSettingsRepo.get(guild), {});
  guildSettingsRepo.set(guild, { welcome_channel_id: id(2) });
  guildSettingsRepo.set(guild, { auto_role_id: id(3) });
  assert.equal(guildSettingsRepo.get(guild).welcome_channel_id, id(2));
  assert.equal(guildSettingsRepo.get(guild).auto_role_id, id(3));
  assert.throws(() => guildSettingsRepo.set(guild, { 'guild_id = 1 --': 'x' }));
});

test('sambutan: placeholder, role berbahaya tidak diberikan, bot dilewati', async () => {
  const guildId = id(10);
  const sent = [];
  const added = [];
  let permissions = 0n;
  const guild = {
    id: guildId,
    name: 'Server $& Uji',
    memberCount: 7,
    ownerId: id(12),
    channels: { fetch: async () => ({ send: async (payload) => sent.push(payload) }) },
  };
  guild.roles = {
    fetch: async () => ({
      id: id(11),
      guild,
      managed: false,
      permissions: new PermissionsBitField(permissions),
      comparePositionTo: () => -1,
    }),
  };
  guild.members = { me: { id: id(13), guild, roles: { highest: {} }, permissions: { has: () => true } } };
  const member = (bot) => ({ id: id(14), guild, user: { bot }, roles: { add: async (r) => added.push(r.id) } });

  await welcomeService.welcome(member(false));
  assert.equal(sent.length, 0);

  guildSettingsRepo.set(guildId, {
    welcome_channel_id: id(15),
    welcome_message: '{user} {server} {jumlah}',
    auto_role_id: id(11),
  });
  await welcomeService.welcome(member(true));
  await welcomeService.welcome(member(false));
  assert.equal(sent[0].content, `<@${id(14)}> Server $& Uji 7`);
  assert.deepEqual(sent[0].allowedMentions, { users: [id(14)] });
  assert.deepEqual(added, [id(11)]);

  // Belum lolos Rules Screening: disambut, tapi role menunggu.
  await welcomeService.welcome({ ...member(false), pending: true });
  assert.equal(added.length, 1);
  await welcomeService.passedScreening({ pending: true }, { ...member(false), pending: false });
  assert.equal(added.length, 2);

  permissions = PermissionFlagsBits.BanMembers;
  await welcomeService.welcome(member(false));
  assert.equal(added.length, 2);
  assert.equal(sent.length, 3);
});

test('jadwal: jam divalidasi, WIB, lewat tengah malam', () => {
  assert.equal(scheduleService.parseTime('7.05'), '07:05');
  assert.equal(scheduleService.parseTime('23:59'), '23:59');
  for (const bad of ['24:00', '20:60', '2000', 'malam']) assert.equal(scheduleService.parseTime(bad), null);

  const evening = { days: '4', time: '20:00' };
  assert.ok(scheduleService.dueDate(evening, Date.parse('2026-12-10T13:00:00Z')));
  assert.ok(scheduleService.dueDate(evening, wib('2026-12-10T20:09:00')));
  assert.ok(!scheduleService.dueDate(evening, wib('2026-12-10T19:59:00')));
  assert.ok(!scheduleService.dueDate(evening, wib('2026-12-10T20:10:00')));
  assert.ok(!scheduleService.dueDate(evening, wib('2026-12-11T20:00:00')));
  // Bot baru hidup lewat tengah malam: masih dalam toleransi, tanggalnya tetap Kamis.
  assert.equal(scheduleService.dueDate({ days: '4', time: '23:55' }, wib('2026-12-11T00:01:00')), '2026-12-10');
  // Malam Jumat jam 00:30 = Jumat dini hari.
  assert.ok(scheduleService.dueDate({ days: '4', time: '00:30' }, wib('2026-12-11T00:30:00')));
  assert.ok(!scheduleService.dueDate({ days: '4', time: '00:30' }, wib('2026-12-10T00:30:00')));
});

test('jadwal: sekali per hari, lobby otomatis, mention squad, batas, pembuat keluar', async () => {
  const [guildId, channelId, creator, friend] = [20, 21, 22, 23].map(id);
  const sent = [];
  let gone = false;
  const client = {
    guilds: {
      fetch: async () => ({
        members: {
          fetch: async () => {
            if (gone) throw Object.assign(new Error('api'), { code: 10007 });
          },
        },
      }),
    },
    channels: {
      fetch: async () => ({
        send: async (payload) => {
          sent.push(payload);
          return { id: 'msg' };
        },
      }),
    },
  };
  const muted = id(24);
  dmSettingsRepo.setDmEnabled(muted, false);
  const squadId = squadRepo.create(guildId, creator, 'inti', [friend, muted]);
  const base = {
    guildId, channelId, creatorId: creator, day: 'malam-jumat', time: '20:00', mode: 'Rank', squadId, message: null,
  };
  const monday = wib('2026-12-07T10:00:00');
  const first = scheduleService.create(base, monday);

  const due = wib('2026-12-10T20:00:00');
  await scheduleService.runDue(client, due);
  await scheduleService.runDue(client, due + 30_000);
  assert.equal(sent.length, 1);
  assert.deepEqual(sent[0].allowedMentions, { users: [friend] });
  assert.equal(sent[0].components.length, 1);

  // Dibuat tepat setelah jamnya: baru jalan minggu depan.
  scheduleService.create(base, due + 60_000);
  await scheduleService.runDue(client, due + 90_000);
  assert.equal(sent.length, 1);

  assert.ok(scheduleService.create(base, monday));
  assert.equal(scheduleService.create(base, monday), null);

  squadRepo.delete(squadId);
  assert.equal(scheduleRepo.get(first, guildId).squad_id, null);

  client.channels.fetch = async () => {
    throw Object.assign(new Error('api'), { code: 10003 });
  };
  await scheduleService.runDue(client, wib('2026-12-17T20:00:00'));
  assert.equal(scheduleRepo.listByGuild(guildId).length, 0);

  scheduleService.create({ ...base, squadId: null }, monday);
  gone = true;
  await scheduleService.runDue(client, wib('2026-12-24T20:00:00'));
  assert.equal(sent.length, 1);
  assert.equal(scheduleRepo.listByGuild(guildId).length, 0);
});

test('statistik: gas + lobby berisi minimal dua orang, per periode', () => {
  const [guildId, host, friend] = [30, 31, 32].map(id);
  const lobby = () =>
    lobbyRepo.create({ guildId, channelId: id(33), hostId: host, mode: 'Rank', timeText: '20.00', slots: 5 });
  lobby(); // sendirian, tidak dihitung
  lobbyRepo.join(lobby(), friend);

  const now = Date.now();
  const { inviteId } = inviteRepo.createInvite(
    {
      guildId, channelId: id(33), inviterId: host, mode: 'Rank', timeText: '20.00',
      message: null, createdAt: now, expiresAt: now + 60_000,
    },
    [{ userId: friend, status: 'pending' }],
    { cooldownMs: 0, quota: 10 },
  );
  inviteRepo.saveAnswer(inviteId, friend, 'gas', { now });

  assert.deepEqual(statsRepo.top(guildId, 0), [{ user_id: friend, total: 2 }, { user_id: host, total: 1 }]);
  assert.deepEqual(statsRepo.top(guildId, now + 60_000), []);
  assert.deepEqual(statsRepo.personal(guildId, friend), { invited: 1, gas: 1, lobbies: 1 });

  assert.equal(periodStart('minggu', wib('2026-12-13T23:00:00')), wib('2026-12-07T00:00:00'));
  assert.equal(periodStart('bulan', wib('2026-12-01T00:30:00')), wib('2026-12-01T00:00:00'));
});

test('jadwal tidak diklaim saat bot sedang dimatikan', async () => {
  const schedule = { guildId: id(1), channelId: id(2), creatorId: id(3), day: 'malam-jumat', time: '20:00', mode: 'Rank', squadId: null, message: null };
  const scheduleId = scheduleService.create(schedule, wib('2026-12-09T10:00:00'));
  await scheduleService.runDue({}, wib('2026-12-10T20:01:00'), () => true);
  assert.equal(scheduleRepo.claimRun(scheduleId, '2026-12-10'), true);
});

test('log moderasi: per server, LOG_CHANNEL_ID tidak bocor ke server lain', async () => {
  const { logAction } = require('../src/lib/modLog');
  const sent = [];
  const channels = {
    900: { guildId: id(1), send: async () => sent.push(900) },
    901: { guildId: id(2), send: async () => sent.push(901) },
  };
  const client = { channels: { fetch: async (channelId) => channels[channelId] } };
  const log = (guildId) =>
    logAction({ client, guildId }, { action: 'kick', executor: { id: id(9) }, target: { id: id(8) } });

  await log(id(1));
  await log(id(2));
  assert.deepEqual(sent, [900], 'server 2 tanpa /setup log tidak boleh menulis ke channel server 1');

  guildSettingsRepo.set(id(2), { log_channel_id: '901' });
  await log(id(2));
  assert.deepEqual(sent, [900, 901]);
});
