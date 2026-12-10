// Uji ngobrol AI dengan fetch tiruan, tanpa koneksi ke Groq.
process.env.GROQ_API_KEY = 'test';

const test = require('node:test');
const assert = require('node:assert/strict');
const aiService = require('../src/services/aiService');

const reply = (content, status = 200) => async (_url, init) => {
  reply.body = JSON.parse(init.body);
  return { status, ok: status < 400, json: async () => ({ choices: [{ message: { content } }] }) };
};
const input = (userId, channelId, question = 'halo') => ({ userId, name: 'Budi', channelId, question });

test('jawaban diingat per channel, lalu dilupakan setelah lama', async () => {
  await aiService.ask(input('1', 'a', 'pertama'), { fetchImpl: reply('satu'), now: 0 });
  await aiService.ask(input('1', 'a', 'kedua'), { fetchImpl: reply('dua'), now: 1000 });
  assert.deepEqual(reply.body.messages.slice(1).map((m) => m.content), ['Budi: pertama', 'satu', 'Budi: kedua']);

  await aiService.ask(input('1', 'a', 'ketiga'), { fetchImpl: reply('tiga'), now: 3_600_000 });
  assert.equal(reply.body.messages.length, 2);
});

test('batas per orang, orang lain tidak terpengaruh', async () => {
  let calls = 0;
  const fetchImpl = async (...args) => {
    calls += 1;
    return reply('ok')(...args);
  };
  for (let i = 0; i < aiService.USER_LIMIT; i += 1) await aiService.ask(input('2', 'b'), { fetchImpl, now: i });
  assert.match(await aiService.ask(input('2', 'b'), { fetchImpl, now: 100 }), /Santai dulu/);
  assert.equal(calls, aiService.USER_LIMIT);
  assert.equal(await aiService.ask(input('3', 'b'), { fetchImpl, now: 100 }), 'ok');
  assert.equal(await aiService.ask(input('2', 'b'), { fetchImpl, now: aiService.USER_WINDOW_MS + 200 }), 'ok');
});

test('gagal tetap dijawab ramah, link tersamar dipecah, panjang dipotong', async () => {
  assert.match(await aiService.ask(input('4', 'c'), { fetchImpl: reply('', 429) }), /jatah gratis/);
  assert.match(await aiService.ask(input('4', 'c'), { fetchImpl: reply('', 500) }), /bermasalah/);
  const offline = async () => {
    throw new Error('offline');
  };
  assert.match(await aiService.ask(input('4', 'c'), { fetchImpl: offline }), /nggak nyahut/);
  assert.equal(await aiService.ask(input('4', 'c'), { fetchImpl: reply('[klik](https://x.y)') }), '[klik] (https://x.y)');
  assert.ok((await aiService.ask(input('4', 'c'), { fetchImpl: reply('a'.repeat(5000)) })).length < 2000);
});

test('tanpa API key, fitur mati dengan pesan jelas', async () => {
  delete process.env.GROQ_API_KEY;
  assert.match(await aiService.ask(input('5', 'd'), { fetchImpl: () => assert.fail() }), /belum diaktifkan/);
});

test('tag: hanya tag langsung dari manusia yang dijawab, tag bot dibuang dari pertanyaan', async (t) => {
  const asked = [];
  t.mock.method(aiService, 'ask', async (payload) => (asked.push(payload), 'jawab'));
  const { execute } = require('../src/events/messageCreate');
  const replies = [];
  const message = (content, { bot = false, tagged = true } = {}) => ({
    content,
    client: { user: { id: '99' } },
    author: { id: '1', bot, username: 'budi' },
    inGuild: () => true,
    mentions: { users: { has: () => tagged }, members: new Map([['5', { displayName: 'Andi' }]]) },
    member: { displayName: 'Budi' },
    channelId: 'c',
    channel: { sendTyping: async () => {} },
    reply: async (payload) => replies.push(payload),
  });

  await execute(message('halo semua', { tagged: false }));
  await execute(message('<@99> aku bot', { bot: true }));
  assert.equal(replies.length, 0);

  await execute(message('<@99> sapa <@5> dong'));
  assert.equal(asked[0].question, 'sapa @Andi dong');
  assert.deepEqual(replies[0].allowedMentions, { parse: [], repliedUser: true });
});

test('tanda pisah panjang tidak pernah sampai ke user', async () => {
  process.env.GROQ_API_KEY = 'test';
  const raw = ['Deh—aku coba. Jam 8–10 – santai', '— satu', 'bersenang‑senang'].join('\n');
  const answer = await aiService.ask(input('6', 'e'), { fetchImpl: reply(raw) });
  assert.equal(answer, ['Deh, aku coba. Jam 8-10, santai', '- satu', 'bersenang-senang'].join('\n'));
});

test('basa-basi penutup dibuang, ucapan selamat yang diminta tetap ada', async () => {
  process.env.GROQ_API_KEY = 'test';
  const say = (userId, text) => aiService.ask(input(userId, userId), { fetchImpl: reply(text) });
  assert.equal(await say('7', 'Coba Parasite. Selamat nonton!'), 'Coba Parasite.');
  assert.equal(await say('8', 'Selamat ulang tahun, Budi!'), 'Selamat ulang tahun, Budi!');
});

test('wkwk dibuang dari jawaban', async () => {
  process.env.GROQ_API_KEY = 'test';
  const say = (userId, text) => aiService.ask(input(userId, userId), { fetchImpl: reply(text) });
  assert.equal(await say('9', 'Gua Vexa, bot nongkrong lo. Wkwk.'), 'Gua Vexa, bot nongkrong lo.');
  assert.equal(await say('10', 'Wkwkwk, bisa aja lo'), 'bisa aja lo');
});
