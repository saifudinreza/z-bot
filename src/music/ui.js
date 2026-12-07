// Pembuat teks, embed, dan tombol musik.
const { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder } = require('discord.js');
const { chunkItems } = require('../lib/paginate');
const { safeText } = require('../lib/replies');

const COLOR = 0x5865f2;
const PER_PAGE = 10;
const LOOP_LABELS = { off: 'Off', track: 'Lagu', queue: 'Antrean' };

// Judul lagu berasal dari orang lain: dipotong dan di-escape supaya tidak jadi markdown atau link.
function cleanText(text, max = 100) {
  const raw = String(text || '-').replace(/\s+/g, ' ').replace(/\[/g, '(').replace(/\]/g, ')');
  // Awalan #, -, atau > bisa jadi heading, daftar, atau kutipan.
  return safeText(raw.length > max ? `${raw.slice(0, max - 1)}…` : raw).replace(/^ ?([#>-])/, '\\$1');
}

const trackLine = (track) => `**${cleanText(track.title)}** - ${cleanText(track.author, 60)}`;

function trackEmbed(heading, track) {
  const embed = new EmbedBuilder()
    .setColor(COLOR)
    .setAuthor({ name: heading })
    .setDescription(`[${cleanText(track.title)}](${track.url})\n${cleanText(track.author, 60)}`);
  if (track.thumbnail?.startsWith('http')) embed.setThumbnail(track.thumbnail);
  if (track.requestedBy) embed.addFields({ name: 'Diminta', value: `<@${track.requestedBy.id}>`, inline: true });
  return embed;
}

function nowPlayingMessage(track) {
  const button = (action, emoji, label) =>
    new ButtonBuilder().setCustomId(`musik:${action}:${track.id}`).setEmoji(emoji).setLabel(label).setStyle(ButtonStyle.Secondary);

  return {
    embeds: [trackEmbed('Now playing', track).addFields({ name: 'Durasi', value: track.duration, inline: true })],
    components: [
      new ActionRowBuilder().addComponents(
        button('toggle', '⏯️', 'Pause/Resume'),
        button('skip', '⏭️', 'Skip'),
        button('stop', '⏹️', 'Stop'),
      ),
    ],
  };
}

function nowPlayingDetail({ current, volume, loop, progressBar }) {
  return trackEmbed('Lagi diputar', current).addFields(
    { name: 'Volume', value: `${volume}%`, inline: true },
    { name: 'Loop', value: LOOP_LABELS[loop], inline: true },
    { name: 'Progress', value: progressBar || current.duration },
  );
}

function formatDuration(ms) {
  const total = Math.floor(ms / 1000);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = String(total % 60).padStart(2, '0');
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, '0')}:${seconds}` : `${minutes}:${seconds}`;
}

function queuePages({ current, tracks, loop }) {
  const pages = tracks.length > 0 ? chunkItems(tracks, PER_PAGE) : [[]];
  const totalMs = [current, ...tracks].reduce((sum, track) => sum + (track.durationMS || 0), 0);

  return pages.map((page, pageIndex) => {
    const lines = page.map(
      (track, i) => `${pageIndex * PER_PAGE + i + 1}. ${trackLine(track)} \`${track.duration}\``,
    );
    return new EmbedBuilder()
      .setColor(COLOR)
      .setTitle('Antrean musik')
      .setDescription(
        [`▶️ ${trackLine(current)} \`${current.duration}\``, '', ...(lines.length ? lines : ['Belum ada lagu berikutnya.'])]
          .join('\n')
          .slice(0, 4096),
      )
      .setFooter({
        text: `Halaman ${pageIndex + 1}/${pages.length} · ${tracks.length + 1} lagu · ${formatDuration(totalMs)} · Loop: ${LOOP_LABELS[loop]}`,
      });
  });
}

module.exports = { LOOP_LABELS, cleanText, trackLine, nowPlayingMessage, nowPlayingDetail, queuePages };
