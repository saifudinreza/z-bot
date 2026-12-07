const { Events } = require('discord.js');
const welcomeService = require('../services/welcomeService');

module.exports = {
  name: Events.GuildMemberAdd,
  execute: (member) => welcomeService.welcome(member),
};
