const { RESTJSONErrorCodes } = require('discord.js');

async function isBanned(guild, userId) {
  try {
    await guild.bans.fetch({ user: userId, force: true });
    return true;
  } catch (error) {
    if (error.code === RESTJSONErrorCodes.UnknownBan) return false;
    throw error;
  }
}

module.exports = { isBanned };
