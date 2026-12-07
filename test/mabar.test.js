// Uji logika ajakan, tombol, pengingat, squad, dan lobby tanpa koneksi ke Discord.
process.env.DB_PATH = ':memory:';
// Nilai palsu supaya test jalan tanpa .env.
for (const name of ['DISCORD_TOKEN', 'CLIENT_ID', 'GUILD_ID']) process.env[name] ||= 'test';

const test = require('node:test');
const assert = require('node:assert/strict');
const db = require('../src/lib/db');
const inviteRepo = require('../src/repositories/inviteRepo');
const squadRepo = require('../src/repositories/squadRepo');
const lobbyRepo = require('../src/repositories/lobbyRepo');
const dmSettingsRepo = require('../src/repositories/dmSettingsRepo');
const inviteService = require('../src/services/inviteService');
const scheduler = require('../src/services/reminderScheduler');
const ajakButton = require('../src/buttons/ajak');
const lobbyButton = require('../src/buttons/lobby');
const { parseUserIds } = require('../src/lib/text');
const { safeText } = require('../src/lib/replies');
const dmQueue = require('../src/lib/dmQueue');
const { loadCommands, loadButtons } = require('../src/lib/loader');

dmQueue.settings.delayMs = 0;

const id = (n) => String(100000000000000000n + BigInt(n));
const apiError = (code) => Object.assign(new Error('api'), { code });

function fakeDiscord({ closed = [], bots = [], gone = [] } = {}) {
  const sent = { dm: [], channel: [], edits: [] };
  const channel = {
    id: id(900),
    send: async (payload) => {
      sent.channel.push(payload);
      return { id: `recap${sent.channel.length}` };
    },
    messages: { edit: async (messageId, payload) => sent.edits.push({ messageId, ...payload }) },
  };
  const guild = { id: id(800), name: 'Server Uji' };
  guild.members = {
    fetch: async (userId) => {
      if (gone.includes(userId)) throw apiError(10007);
      return {
        id: userId,
        displayName: `user-${userId.slice(-2)}`,
        user: { bot: bots.includes(userId) },
        send: async (payload) => {
          if (closed.includes(userId)) throw apiError(50007);
          sent.dm.push({ userId, ...payload });
          return { id: `dm-${userId}` };
        },
      };
    },
  };
  const client = {
    guilds: { fetch: async () => guild },
    channels: { fetch: async () => channel },
    users: { send: async (userId, payload) => sent.dm.push({ userId, ...payload }) },
  };
  guild.client = client;
  return { guild, channel, client, sent };
}

const invite = (discord, inviterId, targetIds) =>
  inviteService.sendInvites({
    guild: discord.guild,
    channel: discord.channel,
    inviter: { id: inviterId, displayName: 'Reza' },
    targetIds,
    mode: 'Rank',
    timeText: '20.00',
    message: null,
  });

function click(discord, customId, userId) {
  const calls = [];
  const record = (type) => async (payload) => {
    calls.push({ type, ...payload });
  };
  return {
    calls,
    interaction: {
      customId,
      user: { id: userId },
      client: discord.client,
      message: { content: '' },
      reply: record('reply'),
      update: record('update'),
      followUp: record('followUp'),
    },
  };
}

test('semua command dan tombol termuat', () => {
  const { commands, skipped } = loadCommands();
  assert.equal(skipped, 0);
  for (const name of ['ajak', 'squad', 'lobby', 'dm']) {
    assert.ok(commands.find((c) => c.data.name === name).data.toJSON());
  }
  const prefixes = loadButtons().map((b) => b.prefix);
  for (const prefix of ['ajak', 'lobby']) assert.ok(prefixes.includes(prefix), prefix);
});

test('mention diparse, role dan channel diabaikan, link tersamar dinetralkan', () => {
  assert.deepEqual(parseUserIds(`<@${id(1)}> <@!${id(2)}> <@&${id(3)}> <#${id(4)}> <@${id(1)}> <@99999999999999999999>`), [id(1), id(2)]);
  assert.doesNotMatch(safeText('[a](https://x.y) [b](https://x.y)'), /(?<!\\)\[/);
});

test('ajakan: pembersihan target, batas 10, DM tertutup, dm off, cooldown', async () => {
  const [host, a, b, c, bot, gone] = [1, 11, 12, 13, 14, 15].map(id);
  const discord = fakeDiscord({ closed: [b], bots: [bot], gone: [gone] });
  dmSettingsRepo.setDmEnabled(c, false);

  const result = await invite(discord, host, [a, a, b, c, bot, gone, host]);
  assert.deepEqual(result.results.map((r) => r.status), ['pending', 'dm_closed', 'dm_off']);
  assert.deepEqual(result.notMember, [gone]);
  assert.equal(discord.sent.dm.length, 1);
  assert.equal(discord.sent.channel.length, 1);
  assert.deepEqual(discord.sent.channel[0].allowedMentions, { users: [b, c] });

  const again = await invite(discord, id(2), [a, b, c]);
  assert.deepEqual(again.results.map((r) => r.status), ['cooldown', 'cooldown', 'cooldown']);
  assert.equal(discord.sent.channel.length, 2);
  assert.deepEqual(discord.sent.channel[1].allowedMentions, { users: [] });

  const tooMany = await invite(discord, host, Array.from({ length: 11 }, (_, i) => id(100 + i)));
  assert.equal(tooMany.ok, false);
  assert.match(tooMany.reason, /Maksimal 10/);
});

test('tombol DM, ganti jawaban, rekap diedit, pengingat sekali', async () => {
  const [host, a, stranger] = [3, 21, 22].map(id);
  const discord = fakeDiscord();
  const { inviteId } = await invite(discord, host, [a]);

  const wrong = click(discord, `ajak:jawab:${inviteId}:gas`, stranger);
  await ajakButton.execute(wrong.interaction);
  assert.equal(wrong.calls[0].type, 'reply');

  await ajakButton.execute(click(discord, `ajak:jawab:${inviteId}:nanti`, a).interaction);
  assert.equal(inviteRepo.getTarget(inviteId, a).status, 'nanti');
  assert.equal(discord.sent.channel.length, 1);
  assert.equal(discord.sent.edits.at(-1).messageId, 'recap1');

  // Belum jatuh tempo.
  await scheduler.tick(discord.client);
  assert.equal(discord.sent.dm.length, 1);

  db.prepare('UPDATE invite_targets SET remind_at = 0 WHERE invite_id = ?').run(inviteId);
  await scheduler.tick(discord.client);
  await scheduler.tick(discord.client);
  assert.equal(discord.sent.dm.length, 2);

  // Klik Nanti lagi setelah diingatkan tidak memicu pengingat kedua.
  await ajakButton.execute(click(discord, `ajak:jawab:${inviteId}:nanti`, a).interaction);
  db.prepare('UPDATE invite_targets SET remind_at = 0 WHERE invite_id = ?').run(inviteId);
  await scheduler.tick(discord.client);
  assert.equal(discord.sent.dm.length, 2);

  await ajakButton.execute(click(discord, `ajak:ingat:${inviteId}:gas`, a).interaction);
  assert.equal(inviteRepo.getTarget(inviteId, a).status, 'gas');

  db.prepare('UPDATE invites SET expires_at = 0 WHERE id = ?').run(inviteId);
  const late = click(discord, `ajak:jawab:${inviteId}:tidak`, a);
  await ajakButton.execute(late.interaction);
  assert.match(late.calls[0].content, /kedaluwarsa/);
  assert.equal(inviteRepo.getTarget(inviteId, a).status, 'gas');
});

test('squad: nama tidak peka huruf besar, per pemilik, hapus ikut anggota', () => {
  const [guild, owner, other] = [800, 4, 5].map(id);
  const squadId = squadRepo.create(guild, owner, 'Squad Malam', [id(31), id(32)]);
  squadRepo.create(guild, other, 'Squad Malam', [id(33)]);

  assert.equal(squadRepo.findByName(guild, owner, 'squad malam').members.length, 2);
  assert.throws(() => squadRepo.create(guild, owner, 'SQUAD MALAM', []));
  assert.deepEqual(squadRepo.searchNames(guild, owner, 'MAL'), ['Squad Malam']);
  assert.deepEqual(squadRepo.searchNames(guild, owner, '%'), []);

  squadRepo.delete(squadId);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM squad_members WHERE squad_id = ?').get(squadId).n, 0);
});

test('lobby: penuh, ping dibatasi, host tidak bisa keluar, hanya host menutup', async () => {
  const [host, a, b] = [6, 41, 42].map(id);
  const discord = fakeDiscord();
  const lobbyId = lobbyRepo.create({
    guildId: id(800), channelId: id(900), hostId: host, mode: 'Rank', timeText: '20.00', slots: 2,
  });
  const press = async (action, userId) => {
    const c = click(discord, `lobby:${action}:${lobbyId}`, userId);
    await lobbyButton.execute(c.interaction);
    return c.calls;
  };

  assert.deepEqual((await press('ikut', a)).map((c) => c.type), ['update', 'followUp']);
  assert.equal(lobbyRepo.get(lobbyId).status, 'full');
  assert.match((await press('ikut', b))[0].content, /penuh/);
  assert.match((await press('ikut', a))[0].content, /udah ikut/);
  assert.match((await press('keluar', host))[0].content, /Host/);

  await press('keluar', a);
  assert.equal(lobbyRepo.get(lobbyId).status, 'open');
  // Penuh lagi dalam 10 menit: tidak ping ulang.
  assert.deepEqual((await press('ikut', a)).map((c) => c.type), ['update']);

  assert.match((await press('tutup', a))[0].content, /Cuma host/);
  await press('tutup', host);
  assert.equal(lobbyRepo.get(lobbyId).status, 'closed');
  assert.match((await press('ikut', b))[1].content, /ditutup/);
});

test('kuota pengajak berlaku juga untuk ajakan bersamaan', async () => {
  const discord = fakeDiscord();
  const group = (start) => Array.from({ length: 10 }, (_, i) => id(start + i));
  const results = await Promise.all([200, 220, 240].map((start) => invite(discord, id(7), group(start))));

  assert.deepEqual(results.map((r) => r.ok), [true, true, false]);
  assert.match(results[2].reason, /Maksimal 20/);
  assert.equal(discord.sent.dm.length, 20);
});

test('ajakan yang terputus karena restart: yang belum di-DM di-mention di channel', async () => {
  const [host, a] = [8, 51].map(id);
  const discord = fakeDiscord();
  const now = Date.now();
  const { inviteId } = inviteRepo.createInvite(
    {
      guildId: id(800), channelId: id(900), inviterId: host, mode: 'Rank', timeText: '20.00',
      message: null, createdAt: now, expiresAt: now + 60_000,
    },
    [{ userId: a, status: 'pending' }],
    { cooldownMs: 600_000, quota: 20 },
  );

  await inviteService.recoverInterrupted(discord.client);
  await inviteService.recoverInterrupted(discord.client);

  assert.equal(inviteRepo.getTarget(inviteId, a).status, 'dm_closed');
  assert.equal(discord.sent.channel.length, 1);
  assert.deepEqual(discord.sent.channel[0].allowedMentions, { users: [a] });
});
