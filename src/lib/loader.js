const fs = require('node:fs');
const path = require('node:path');
const logger = require('./logger');

const SRC_DIR = path.join(__dirname, '..');

function listJsFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.js'))
    .map((entry) => path.join(dir, entry.name));
}

// Satu file rusak tidak boleh menjatuhkan seluruh bot.
function safeRequire(file) {
  try {
    return require(file);
  } catch (error) {
    logger.error(`Gagal memuat ${path.relative(SRC_DIR, file)}`, error);
    return null;
  }
}

function loadCommands(commandsDir = path.join(SRC_DIR, 'commands')) {
  const commands = new Map();
  let skipped = 0;

  const categories = fs
    .readdirSync(commandsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory());

  for (const category of categories) {
    for (const file of listJsFiles(path.join(commandsDir, category.name))) {
      const command = safeRequire(file);
      if (!command?.data?.name || typeof command.execute !== 'function') {
        logger.warn(`Command dilewati (butuh data dan execute): ${path.relative(SRC_DIR, file)}`);
        skipped += 1;
        continue;
      }

      const { name } = command.data;
      if (commands.has(name)) {
        throw new Error(`Nama command duplikat: /${name} (${path.relative(SRC_DIR, file)})`);
      }
      commands.set(name, { ...command, category: category.name });
    }
  }

  return { commands: [...commands.values()], skipped };
}

function loadButtons(buttonsDir = path.join(SRC_DIR, 'buttons')) {
  const buttons = [];
  for (const file of listJsFiles(buttonsDir)) {
    const button = safeRequire(file);
    if (!button?.prefix || typeof button.execute !== 'function') {
      logger.warn(`Handler tombol dilewati (butuh prefix dan execute): ${path.relative(SRC_DIR, file)}`);
      continue;
    }
    buttons.push(button);
  }
  return buttons;
}

// Handler yang masih jalan, supaya shutdown bisa menunggunya sebelum database ditutup.
const pending = new Set();
let draining = false;

function drainEvents() {
  draining = true;
  return Promise.allSettled(pending);
}

function loadEvents(client, eventsDir = path.join(SRC_DIR, 'events')) {
  for (const file of listJsFiles(eventsDir)) {
    const event = safeRequire(file);
    if (!event?.name || typeof event.execute !== 'function') {
      logger.warn(`Event dilewati (butuh name dan execute): ${path.relative(SRC_DIR, file)}`);
      continue;
    }

    const run = async (args) => {
      try {
        await event.execute(...args);
      } catch (error) {
        logger.error(`Error di event ${event.name}`, error);
      }
    };
    const listener = (...args) => {
      if (draining) return;
      const task = run(args).finally(() => pending.delete(task));
      pending.add(task);
    };
    client[event.once ? 'once' : 'on'](event.name, listener);
  }
}

module.exports = { loadCommands, loadButtons, loadEvents, drainEvents };
