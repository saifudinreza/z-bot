const { escapeMarkdown } = require('discord.js');

const USER_MENTION = /<@!?(\d{17,20})>/g;

// Mention role (<@&id>) dan channel (<#id>) tidak cocok dengan pola ini.
const parseUserIds = (text) => [...new Set([...text.matchAll(USER_MENTION)].map((match) => match[1]))];

// Untuk teks bebas dari user yang ditampilkan bot. Semua kurung siku di-escape supaya
// tidak bisa dibuat link tersamar ([klik](url)). Opsi maskedLink bawaan hanya kena link pertama.
const safeText = (text) => escapeMarkdown(String(text)).replace(/[[\]]/g, '\\$&');

const mention = (userId) => `<@${userId}>`;

module.exports = { parseUserIds, safeText, mention };
