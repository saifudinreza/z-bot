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
  CREATE TABLE guild_settings (
    guild_id            TEXT PRIMARY KEY,
    welcome_channel_id  TEXT,
    welcome_message     TEXT,
    auto_role_id        TEXT,
    schedule_channel_id TEXT,
    updated_at          INTEGER NOT NULL
  );

  CREATE TABLE schedules (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    guild_id      TEXT NOT NULL,
    channel_id    TEXT NOT NULL,
    creator_id    TEXT NOT NULL,
    -- Hari malamnya, dipisah koma. 0 = Minggu, 4 = Kamis (malam Jumat).
    days          TEXT NOT NULL,
    -- "HH:MM" dalam WIB.
    time          TEXT NOT NULL,
    mode          TEXT NOT NULL,
    squad_id      INTEGER REFERENCES squads(id) ON DELETE SET NULL,
    message       TEXT,
    active        INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
    -- "YYYY-MM-DD" WIB, supaya pengumuman tidak ganda setelah restart.
    last_run_date TEXT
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
