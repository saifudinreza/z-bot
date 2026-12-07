const { Events } = require('discord.js');
const welcomeService = require('../services/welcomeService');

module.exports = {
  name: Events.GuildMemberUpdate,
  execute: (oldMember, newMember) => welcomeService.passedScreening(oldMember, newMember),
};
