const { ApplicationIntegrationType, InteractionContextType, REST, Routes } = require('discord.js');
const config = require('./config');
const logger = require('./lib/logger');
const { loadCommands } = require('./lib/loader');

async function main() {
  const clear = process.argv.includes('--clear');
  let body = [];

  if (!clear) {
    const { commands, skipped } = loadCommands();
    // PUT mengganti seluruh daftar, jadi file rusak akan menghapus command-nya dari Discord.
    if (skipped > 0) throw new Error(`${skipped} file command gagal dimuat. Perbaiki dulu.`);
    // Semua command butuh server, jadi jangan tampil di DM.
    body = commands.map((command) => ({
      ...command.data.toJSON(),
      contexts: [InteractionContextType.Guild],
      integration_types: [ApplicationIntegrationType.GuildInstall],
    }));
  }

  const rest = new REST().setToken(config.token);
  // Global: berlaku di semua server tempat Vexa ditambahkan.
  const result = await rest.put(Routes.applicationCommands(config.clientId), { body });

  // Sisa pendaftaran lama per server dihapus, supaya command tidak muncul dobel.
  if (config.guildId) {
    await rest.put(Routes.applicationGuildCommands(config.clientId, config.guildId), { body: [] });
  }

  logger.info(
    clear
      ? 'Semua command sudah dihapus.'
      : `Berhasil mendaftarkan ${result.length} command global. Bisa butuh beberapa menit sampai muncul di semua server.`,
  );
}

main().catch((error) => {
  logger.error(`Gagal mendaftarkan command: ${error.message}`);
  process.exitCode = 1;
});
