const { Events } = require('discord.js');
const voiceSession = require('../voice/session');

module.exports = {
  name: Events.VoiceStateUpdate,
  execute(oldState, newState) {
    voiceSession.handleVoiceState(oldState, newState);
  },
};
