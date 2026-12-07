const { REST, Routes } = require('discord.js');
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
    body = commands.map((command) => command.data.toJSON());
  }

  const rest = new REST().setToken(config.token);
  const result = await rest.put(Routes.applicationGuildCommands(config.clientId, config.guildId), { body });

  logger.info(
    clear
      ? 'Semua command di server sudah dihapus.'
      : `Berhasil mendaftarkan ${result.length} command ke server.`,
  );
}

main().catch((error) => {
  logger.error(`Gagal mendaftarkan command: ${error.message}`);
  process.exitCode = 1;
});
