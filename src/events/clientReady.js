const { ActivityType, Events } = require('discord.js');
const logger = require('../lib/logger');
const inviteService = require('../services/inviteService');
const reminderScheduler = require('../services/reminderScheduler');
const backupScheduler = require('../services/backupScheduler');

module.exports = {
  name: Events.ClientReady,
  once: true,
  async execute(client) {
    client.user.setActivity('/help', { type: ActivityType.Listening });
    logger.info(`Z bot online sebagai ${client.user.tag}`);
    reminderScheduler.start(client);
    backupScheduler.start();
    await inviteService.recoverInterrupted(client);
  },
};
