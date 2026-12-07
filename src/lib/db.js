// Satu koneksi SQLite untuk seluruh bot (require() di-cache Node, jadi otomatis singleton).
const fs = require('node:fs');
const path = require('node:path');
const Database = require('better-sqlite3');
const migrations = require('./migrations');
const logger = require('./logger');

// DB_PATH hanya dipakai test, supaya tidak menyentuh database asli.
const dbPath = process.env.DB_PATH || path.join(__dirname, '..', '..', 'data', 'zare.db');
if (dbPath !== ':memory:') fs.mkdirSync(path.dirname(dbPath), { recursive: true });

const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

// Versi skema disimpan di PRAGMA user_version bawaan SQLite.
function migrate() {
  const current = db.pragma('user_version', { simple: true });
  for (let version = current; version < migrations.length; version += 1) {
    db.transaction(() => {
      db.exec(migrations[version]);
      db.pragma(`user_version = ${version + 1}`);
    })();
    logger.info(`Database dimigrasi ke versi ${version + 1}`);
  }
}

migrate();

module.exports = db;
