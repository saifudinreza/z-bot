// Daftar member yang menolak didengarkan, dan pemakaian STT per hari. Tidak ada audio atau
// transkrip yang disimpan.
const db = require('../lib/db');

const selectIgnored = db.prepare('SELECT 1 FROM voice_ignored WHERE user_id = ?');
const insertIgnored = db.prepare('INSERT OR IGNORE INTO voice_ignored (user_id, created_at) VALUES (?, ?)');
const deleteIgnored = db.prepare('DELETE FROM voice_ignored WHERE user_id = ?');
const selectUsage = db.prepare('SELECT seconds, requests FROM voice_usage WHERE day = ?');
const addUsage = db.prepare(`
  INSERT INTO voice_usage (day, seconds, requests) VALUES (?, ?, 1)
  ON CONFLICT (day) DO UPDATE SET seconds = seconds + excluded.seconds, requests = requests + 1
`);

module.exports = {
  isIgnored: (userId) => selectIgnored.get(userId) !== undefined,
  setIgnored: (userId, ignored) => {
    if (ignored) insertIgnored.run(userId, Date.now());
    else deleteIgnored.run(userId);
  },
  getUsage: (day) => selectUsage.get(day) ?? { seconds: 0, requests: 0 },
  addUsage: (day, seconds) => {
    addUsage.run(day, seconds);
  },
};
