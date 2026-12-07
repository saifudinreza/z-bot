const { ApplicationCommandOptionType, EmbedBuilder, MessageFlags, SlashCommandBuilder } = require('discord.js');

const CATEGORY_LABELS = {
  utility: '🛠️ Umum',
  member: '👥 Member',
  mabar: '🎮 Mabar',
  music: '🎵 Musik',
  voice: '🎤 Suara',
};
const FIELD_LIMIT = 1024;
const COLOR = 0x5865f2;
// Batas Discord 6000 karakter per embed, disisakan sedikit ruang.
const EMBED_LIMIT = 5900;

const isAdminOnly = (json) => json.default_member_permissions != null;

// Satu baris per command, atau per subcommand kalau command punya subcommand.
function describe(json) {
  const lock = isAdminOnly(json) ? ' 🔒' : '';
  const lines = [];

  for (const option of json.options ?? []) {
    if (option.type === ApplicationCommandOptionType.Subcommand) {
      lines.push(`\`/${json.name} ${option.name}\`${lock} - ${option.description}`);
    } else if (option.type === ApplicationCommandOptionType.SubcommandGroup) {
      for (const sub of option.options ?? []) {
        lines.push(`\`/${json.name} ${option.name} ${sub.name}\`${lock} - ${sub.description}`);
      }
    }
  }

  return lines.length > 0 ? lines : [`\`/${json.name}\`${lock} - ${json.description}`];
}

function chunk(lines) {
  const chunks = [''];
  for (const line of lines) {
    const last = chunks.length - 1;
    if (chunks[last] && chunks[last].length + line.length + 1 > FIELD_LIMIT) chunks.push(line);
    else chunks[last] += chunks[last] ? `\n${line}` : line;
  }
  return chunks;
}

function toFields(byCategory) {
  const fields = [];
  for (const [category, lines] of byCategory) {
    const label = CATEGORY_LABELS[category] ?? category;
    chunk(lines).forEach((value, i) => fields.push({ name: i === 0 ? label : `${label} (lanjutan)`, value }));
  }
  return fields;
}

const fieldsLength = (fields) => fields.reduce((total, f) => total + f.name.length + f.value.length, 0);

function overviewEmbed(commands) {
  const byCategory = new Map();
  for (const command of commands.values()) {
    const lines = byCategory.get(command.category) ?? [];
    lines.push(...describe(command.data.toJSON()));
    byCategory.set(command.category, lines);
  }

  const title = 'Daftar command Zare';
  const description = '🔒 = khusus admin. Detail: `/help command:<nama>`';
  let fields = toFields(byCategory);

  // Terlalu panjang untuk satu embed: tampilkan nama command saja.
  if (fields.length > 25 || title.length + description.length + fieldsLength(fields) > EMBED_LIMIT) {
    const names = new Map();
    for (const command of commands.values()) {
      const lock = isAdminOnly(command.data.toJSON()) ? ' 🔒' : '';
      names.set(command.category, [...(names.get(command.category) ?? []), `\`/${command.data.name}\`${lock}`]);
    }
    fields = toFields(names);
  }

  return new EmbedBuilder().setColor(COLOR).setTitle(title).setDescription(description).addFields(fields);
}

function optionLines(options = [], prefix = '') {
  return options.flatMap((option) => {
    if (
      option.type === ApplicationCommandOptionType.Subcommand ||
      option.type === ApplicationCommandOptionType.SubcommandGroup
    ) {
      const name = `${prefix}${option.name}`;
      return [`**${name}** - ${option.description}`, ...optionLines(option.options, `${name} `)];
    }
    return [`• \`${option.name}\` (${option.required ? 'wajib' : 'opsional'}) - ${option.description}`];
  });
}

function detailEmbed(command) {
  const json = command.data.toJSON();
  const lines = [json.description];
  if (isAdminOnly(json)) lines.push('🔒 Khusus admin');
  const options = optionLines(json.options);
  if (options.length > 0) lines.push('', ...options);

  return new EmbedBuilder().setColor(COLOR).setTitle(`/${json.name}`).setDescription(lines.join('\n').slice(0, 4096));
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('help')
    .setDescription('Daftar command Zare dan cara pakainya')
    .addStringOption((option) =>
      option.setName('command').setDescription('Lihat detail satu command').setAutocomplete(true),
    ),

  async autocomplete(interaction) {
    const typed = interaction.options.getFocused().toLowerCase().replace(/^\//, '');
    const choices = [...interaction.client.commands.keys()]
      .filter((name) => name.includes(typed))
      .slice(0, 25)
      .map((name) => ({ name: `/${name}`, value: name }));
    await interaction.respond(choices);
  },

  async execute(interaction) {
    const query = interaction.options.getString('command')?.trim().toLowerCase().replace(/^\//, '');
    const flags = MessageFlags.Ephemeral;

    if (!query) {
      return interaction.reply({ embeds: [overviewEmbed(interaction.client.commands)], flags });
    }

    const command = interaction.client.commands.get(query);
    if (!command) {
      return interaction.reply({ content: 'Command itu nggak ketemu. Coba `/help`.', flags });
    }
    return interaction.reply({ embeds: [detailEmbed(command)], flags });
  },
};
