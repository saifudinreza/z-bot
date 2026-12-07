// Opsi mode/jam/pesan dipakai bersama oleh /ajak, /squad ajak, dan /lobby.
const MODES = ['Classic', 'Rank', 'Brawl', 'Custom'];
const DEFAULT_MODE = 'Classic';
const DEFAULT_TIME = 'sekarang';

const addModeOption = (builder) =>
  builder.addStringOption((option) =>
    option
      .setName('mode')
      .setDescription('Mode main (default Classic)')
      .addChoices(...MODES.map((mode) => ({ name: mode, value: mode }))),
  );

const addTimeOption = (builder) =>
  builder.addStringOption((option) =>
    option.setName('jam').setDescription('Kapan mainnya, misal 20.00 (default sekarang)').setMaxLength(20),
  );

const addMessageOption = (builder) =>
  builder.addStringOption((option) => option.setName('pesan').setDescription('Pesan tambahan').setMaxLength(200));

const readInviteOptions = (interaction) => ({
  mode: interaction.options.getString('mode') ?? DEFAULT_MODE,
  timeText: interaction.options.getString('jam')?.trim() || DEFAULT_TIME,
  message: interaction.options.getString('pesan')?.trim() || null,
});

module.exports = { DEFAULT_TIME, addModeOption, addTimeOption, addMessageOption, readInviteOptions };
