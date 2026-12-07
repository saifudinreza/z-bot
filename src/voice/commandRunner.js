// Intent -> service yang sama dengan slash command, jadi aturan dan batasannya juga sama.
// Hanya musik dan ajakan. Moderasi sengaja tidak ada.
const musicService = require('../services/musicService');
const inviteService = require('../services/inviteService');
const squadRepo = require('../repositories/squadRepo');
const { assertAllowed, canJoin, canControl } = require('../music/guards');
const { cleanText } = require('../music/ui');
const { UserError } = require('../lib/userError');
const { DEFAULT_MODE, DEFAULT_TIME } = require('../lib/inviteOptions');

const HELP = '🤔 Nggak ngerti. Coba: putar, skip, jeda, lanjut, stop, volume, ajak squad.';

function control(member, action) {
  assertAllowed(canControl(member));
  return action(member.guild.id);
}

const ACTIONS = {
  async play({ member, channel }, { query }) {
    assertAllowed(canJoin(member));
    const { track, queued, playlist } = await musicService.play({ member, textChannel: channel, query });
    if (playlist) return `➕ ${playlist.count} lagu dari playlist **${cleanText(playlist.title)}** masuk antrean.`;
    return `${queued ? '➕ Masuk antrean:' : '▶️ Memutar'} **${cleanText(track.title)}**`;
  },

  skip({ member }) {
    control(member, musicService.skip);
    return '⏭️ Lagu di-skip.';
  },

  pause({ member }) {
    control(member, musicService.pause);
    return '⏸️ Dijeda.';
  },

  resume({ member }) {
    control(member, musicService.resume);
    return '▶️ Lanjut.';
  },

  stop({ member }) {
    control(member, musicService.stop);
    return '⏹️ Musik distop.';
  },

  volume({ member }, { value, delta }) {
    const next = control(member, (guildId) => {
      const target = value ?? Math.min(100, Math.max(0, musicService.getQueue(guildId).volume + delta));
      musicService.setVolume(guildId, target);
      return target;
    });
    return `🔊 Volume ${next}%.`;
  },

  async ajak({ member, channel }, { squad }) {
    // Squad milik yang bicara. "ajak squad malam" cocok dengan nama "malam" atau "squad malam".
    const find = (name) => squadRepo.findByName(member.guild.id, member.id, name);
    const found = find(squad) ?? find(`squad ${squad}`);
    if (!found) throw new UserError(`Kamu nggak punya squad **${cleanText(squad, 30)}**. Cek \`/squad list\`.`);

    const result = await inviteService.sendInvites({
      guild: member.guild,
      channel,
      inviter: member,
      targetIds: found.members,
      mode: DEFAULT_MODE,
      timeText: DEFAULT_TIME,
      message: null,
    });
    if (!result.ok) throw new UserError(result.reason);
    return `🎮 ${inviteService.summarize(result)}`;
  },
};

// Mengembalikan teks balasan. Penolakan yang sudah diperkirakan dilempar sebagai UserError.
async function runIntent({ intent, args }, context) {
  if (!Object.hasOwn(ACTIONS, intent)) return HELP;
  return ACTIONS[intent](context, args);
}

module.exports = { runIntent };
