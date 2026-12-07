const { ActivityType, Events } = require('discord.js');
const logger = require('../lib/logger');
const inviteService = require('../services/inviteService');
const reminderScheduler = require('../services/reminderScheduler');

module.exports = {
  name: Events.ClientReady,
  once: true,
  async execute(client) {
    client.user.setActivity('/help', { type: ActivityType.Listening });
    logger.info(`Zare online sebagai ${client.user.tag}`);
    reminderScheduler.start(client);
    await inviteService.recoverInterrupted(client);
  },
};
