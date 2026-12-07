// Urutan array = versi skema (index 0 = versi 1).
// Migrasi yang sudah dirilis TIDAK BOLEH diedit. Perubahan skema = tambah item baru di akhir.
// Semua waktu disimpan sebagai Unix timestamp dalam milidetik.
module.exports = [
  `
  CREATE TABLE dm_settings (
    user_id    TEXT PRIMARY KEY,
    dm_enabled INTEGER NOT NULL CHECK (dm_enabled IN (0, 1)),
    updated_at INTEGER NOT NULL
  );

  CREATE TABLE squads (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    guild_id   TEXT NOT NULL,
    owner_id   TEXT NOT NULL,
    -- NOCASE: "Malam" dan "malam" dianggap sama, tapi nama asli tetap disimpan.
    name       TEXT NOT NULL COLLATE NOCASE,
    created_at INTEGER NOT NULL,
    UNIQUE (guild_id, owner_id, name)
  );

  CREATE TABLE squad_members (
    squad_id INTEGER NOT NULL REFERENCES squads(id) ON DELETE CASCADE,
    user_id  TEXT NOT NULL,
    PRIMARY KEY (squad_id, user_id)
  );

  CREATE TABLE invites (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    guild_id         TEXT NOT NULL,
    channel_id       TEXT NOT NULL,
    inviter_id       TEXT NOT NULL,
    mode             TEXT NOT NULL,
    time_text        TEXT NOT NULL,
    message          TEXT,
    recap_message_id TEXT,
    created_at       INTEGER NOT NULL,
    expires_at       INTEGER NOT NULL
  );

  CREATE TABLE invite_targets (
    invite_id     INTEGER NOT NULL REFERENCES invites(id) ON DELETE CASCADE,
    user_id       TEXT NOT NULL,
    status        TEXT NOT NULL
      CHECK (status IN ('pending', 'gas', 'nanti', 'tidak', 'dm_closed', 'dm_off', 'cooldown')),
    dm_message_id TEXT,
    responded_at  INTEGER,
    remind_at     INTEGER,
    reminded      INTEGER NOT NULL DEFAULT 0 CHECK (reminded IN (0, 1)),
    PRIMARY KEY (invite_id, user_id)
  );
  CREATE INDEX idx_invite_targets_user ON invite_targets(user_id);
  CREATE INDEX idx_invite_targets_reminder ON invite_targets(status, remind_at);

  CREATE TABLE lobbies (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    guild_id    TEXT NOT NULL,
    channel_id  TEXT NOT NULL,
    message_id  TEXT,
    host_id     TEXT NOT NULL,
    mode        TEXT NOT NULL,
    time_text   TEXT NOT NULL,
    slots       INTEGER NOT NULL CHECK (slots BETWEEN 2 AND 10),
    status      TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'full', 'closed')),
    -- Kapan terakhir semua peserta di-ping "lobby penuh" (anti-spam).
    notified_at INTEGER,
    created_at  INTEGER NOT NULL
  );

  CREATE TABLE lobby_members (
    lobby_id  INTEGER NOT NULL REFERENCES lobbies(id) ON DELETE CASCADE,
    user_id   TEXT NOT NULL,
    joined_at INTEGER NOT NULL,
    PRIMARY KEY (lobby_id, user_id)
  );
  `,
  `
  -- Member yang menolak suaranya diproses.
  CREATE TABLE voice_ignored (
    user_id    TEXT PRIMARY KEY,
    created_at INTEGER NOT NULL
  );

  -- Pemakaian speech-to-text per hari (WIB). Hanya angka.
  CREATE TABLE voice_usage (
    day      TEXT PRIMARY KEY,
    seconds  REAL NOT NULL,
    requests INTEGER NOT NULL
  );
  `,
];
