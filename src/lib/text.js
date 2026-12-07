const USER_MENTION = /<@!?(\d{17,20})>/g;
// ID di atas batas 64 bit bukan snowflake: Discord menolaknya dengan error validasi.
const MAX_SNOWFLAKE = 2n ** 64n - 1n;

// Mention role (<@&id>) dan channel (<#id>) tidak cocok dengan pola ini.
const parseUserIds = (text) =>
  [...new Set([...text.matchAll(USER_MENTION)].map((match) => match[1]))].filter((id) => BigInt(id) <= MAX_SNOWFLAKE);

const mention = (userId) => `<@${userId}>`;

module.exports = { parseUserIds, mention };
