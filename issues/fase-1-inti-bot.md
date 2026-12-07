# Fase 1: Inti Bot (F1, P0)

**Target fase:** Zare bisa online, membaca command secara otomatis, dan `/ping` serta `/help` berjalan di server.

**Selesai kalau:** `/ping` dan `/help` jalan di server Reza, dan menambah command baru cukup dengan menambah satu file.

| Issue | Judul | Estimasi |
|---|---|---|
| 1.1 | Setup project dan konfigurasi | Kecil |
| 1.2 | Logger dasar | Kecil |
| 1.3 | Loader command dan event | Sedang |
| 1.4 | Entry point dan handler interaksi | Sedang |
| 1.5 | Script `deploy-commands` | Kecil |
| 1.6 | Command `/ping` | Kecil |
| 1.7 | Command `/help` | Kecil |
| 1.8 | (Opsional) ESLint + Prettier | Kecil |

Kerjakan berurutan 1.1 sampai 1.7.

---

## Issue 1.1: Setup project dan konfigurasi

### Tujuan
Menyiapkan fondasi project Node.js beserta konfigurasi environment yang aman.

### Ruang lingkup
- **Termasuk:** `package.json`, `.gitignore`, `.env.example`, modul konfigurasi, struktur folder kosong.
- **Tidak termasuk:** kode bot, `git init` (tanya Reza dulu), membuat `.env` asli (Reza sendiri yang mengisi).

### Spesifikasi
- Runtime: Node.js 22 atau lebih baru. CommonJS (`require`), bukan ESM.
- Dependency yang dipasang di fase ini: `discord.js` (v14 terbaru) dan `dotenv`.
- Script npm:
  - `start`: menjalankan bot.
  - `dev`: menjalankan bot dengan restart otomatis saat file berubah. Pakai fitur bawaan Node (`node --watch`), **tanpa** nodemon.
  - `deploy`: menjalankan script pendaftaran slash command.
- `package.json` punya field `engines` yang menyatakan Node >= 22.

### Rencana implementasi
1. Buat `package.json` dengan `npm init -y`, lalu rapikan: nama `z-bot`, deskripsi, `main` ke `src/index.js`, `private: true` (supaya tidak sengaja ter-publish ke npm).
2. Buat `.gitignore` yang minimal berisi: `node_modules/`, `.env`, `data/`, `*.db`, `*.db-*`, `logs/`.
3. Buat `.env.example` dengan nama variabel yang **kosong** nilainya: `DISCORD_TOKEN`, `CLIENT_ID`, `GUILD_ID`, `LOG_CHANNEL_ID`. `CLIENT_ID` boleh diisi Application ID dari PRD karena bukan rahasia.
4. Buat `src/config.js`:
   - Memuat `.env` lewat `dotenv` di baris paling awal.
   - Mengekspor objek config yang sudah divalidasi.
   - Variabel wajib di fase ini: `DISCORD_TOKEN`, `CLIENT_ID`, `GUILD_ID`. `LOG_CHANNEL_ID` opsional (dipakai di Fase 2).
   - Kalau ada variabel wajib yang kosong, cetak pesan jelas seperti "DISCORD_TOKEN belum diisi di .env", lalu keluar dengan exit code 1.
   - **Jangan pernah mencetak nilai variabelnya**, cukup namanya.
   - Daftar intents juga ditaruh di sini (lihat catatan intents di bawah).
5. Buat folder kosong sesuai PRD: `src/commands/utility`, `src/events`, `src/lib`, `data/`. Isi `data/` dengan `.gitkeep` supaya foldernya tetap ada di git.

**Alasan desain:** config dipusatkan di satu file supaya file lain tidak membaca `process.env` langsung. Kalau ada yang salah, bot langsung gagal di awal dengan pesan jelas, bukan error aneh di tengah jalan.

### Catatan intents
PRD mendaftar 6 intents. Best practice-nya adalah **hanya meminta intents yang benar-benar dipakai**. Intents privileged yang tidak perlu menambah beban dan data yang diterima bot.

| Intent | Dipakai mulai | Untuk |
|---|---|---|
| `Guilds` | Fase 1 | Wajib untuk slash command |
| `GuildMembers` | Fase 2 | `/member list`, fetch member |
| `GuildVoiceStates` | Fase 4 | Musik, cek user di voice |
| `GuildPresences` | Fase 7 (P2) | Status online |
| `GuildMessages`, `MessageContent` | Tidak dipakai | Semua interaksi lewat slash command dan tombol |

Di Fase 1 cukup `Guilds`. Tambah intent lain hanya di fase yang membutuhkannya.

### Kriteria selesai
- [ ] `npm install` berhasil tanpa error.
- [ ] `.env` ada di `.gitignore`.
- [ ] `.env.example` ada dan isinya kosong (kecuali `CLIENT_ID`).
- [ ] Menjalankan bot tanpa `.env` menampilkan pesan jelas variabel mana yang kurang, lalu keluar dengan rapi.
- [ ] Tidak ada file yang mencetak nilai token.

### Cara uji manual
1. Ganti nama `.env` sementara, lalu jalankan `npm start`. Harus muncul pesan "... belum diisi" dan proses berhenti.
2. Kembalikan `.env`. Langkah ini dilakukan Reza, implementor tidak membuka file itu.

---

## Issue 1.2: Logger dasar

### Tujuan
Satu modul logging yang dipakai seluruh bot, supaya format log konsisten.

### Ruang lingkup
- **Termasuk:** log ke console dengan level dan timestamp.
- **Tidak termasuk:** kirim log ke channel Discord (Fase 2, Issue 2.1), simpan ke file.

### Spesifikasi
- File: `src/lib/logger.js`.
- Fungsi: `info`, `warn`, `error`, `debug`.
- Format: `[2026-12-07 20:15:03] [INFO] pesan`.
- `debug` hanya tampil kalau `NODE_ENV` bukan `production`.
- `error` menerima objek Error dan mencetak stack trace-nya.

### Rencana implementasi
- Bungkus `console.log`/`console.error`. Tanpa library tambahan (winston/pino tidak perlu untuk bot sekecil ini).
- Timestamp pakai zona Asia/Jakarta (`Intl.DateTimeFormat` atau `toLocaleString` dengan `timeZone`).
- Desain fungsi dibuat supaya nanti bisa ditambah fungsi `logToChannel` (Fase 2) tanpa mengubah pemanggil yang sudah ada.

**Alasan desain:** tidak menambah dependency. Satu pintu logging memudahkan kalau nanti mau pindah ke file atau layanan log.

### Kriteria selesai
- [ ] Semua file lain memakai `logger`, bukan `console.log` langsung.
- [ ] Error tercetak lengkap dengan stack trace.

---

## Issue 1.3: Loader command dan event

### Tujuan
Command dan event terbaca otomatis dari folder, tanpa perlu didaftarkan manual satu per satu.

### Ruang lingkup
- **Termasuk:** fungsi pemuat command (rekursif per subfolder) dan pemuat event.
- **Tidak termasuk:** isi command dan event.

### Spesifikasi
- File: `src/lib/loader.js`, mengekspor dua fungsi:
  - `loadCommands()`: membaca semua file `.js` di `src/commands/<kategori>/`, mengembalikan daftar command beserta kategorinya.
  - `loadEvents(client)`: membaca semua file di `src/events/` dan memasang listener-nya ke client.
- Fungsi `loadCommands` dipakai di **dua tempat**: oleh bot (`index.js`) dan oleh `deploy-commands.js`. Inilah alasan loader dipisah ke file sendiri.

### Rencana implementasi
1. Pakai `fs.readdirSync` dan `path.join` dengan `__dirname`, jangan path relatif dari working directory. Folder project mengandung spasi (`z bot`), jadi semua path harus lewat `path`, jangan digabung string manual.
2. Untuk setiap file command:
   - Validasi file punya `data` dan `execute`. Kalau tidak ada, `logger.warn` dengan nama file lalu **lewati** (jangan crash).
   - Simpan nama kategori (nama folder) ke objek command, misal di properti `category`.
   - Deteksi **nama command duplikat**. Kalau ada, `logger.error` dan hentikan proses, karena Discord akan menolak.
3. Untuk setiap file event: kalau `once` bernilai true pakai `client.once`, kalau tidak pakai `client.on`. Teruskan semua argumen event ke `execute`.
4. Command disimpan di `client.commands`, sebuah `Collection` (dari discord.js) dengan key nama command.

**Alasan desain:** sesuai PRD ("setiap file di `src/commands/` terbaca tanpa daftar manual"). Validasi di loader mencegah satu file rusak merusak seluruh bot.

### Edge case
- File non-`.js` (misal `.md` catatan) diabaikan.
- Folder kategori kosong tidak menyebabkan error.

### Kriteria selesai
- [ ] Menambah file command baru langsung terbaca tanpa mengubah file lain.
- [ ] File command yang tidak lengkap memunculkan warning dan dilewati.
- [ ] Nama command duplikat terdeteksi.

---

## Issue 1.4: Entry point dan handler interaksi

### Tujuan
Bot bisa login, mencetak "Zare online", dan menjalankan slash command dengan penanganan error yang aman.

### Ruang lingkup
- **Termasuk:** `src/index.js`, event `ready` (di v14 versi baru bernama `clientReady`, cek versi), event `interactionCreate`, penanganan error global.
- **Tidak termasuk:** handler tombol fitur tertentu (dibuat di fase masing-masing). Tapi **siapkan routernya** sekarang.

### Spesifikasi
- Saat online: log `Zare online sebagai <tag bot>` dan set status bot, misalnya "Listening to /help".
- `interactionCreate` meneruskan interaksi ke tujuan yang benar berdasarkan jenisnya:
  - Slash command: cari di `client.commands`, lalu panggil `execute`.
  - Autocomplete: panggil `autocomplete` milik command terkait.
  - Tombol: arahkan berdasarkan **prefix `customId`** (bagian sebelum `:` pertama) ke handler tombol yang terdaftar.
- Kalau command tidak ditemukan, misalnya karena command lama yang masih terdaftar di Discord, balas ephemeral "Command ini sudah nggak ada" dan tulis warning ke log.

### Rencana implementasi
1. **`src/index.js`:**
   - Import config (yang otomatis memvalidasi `.env`).
   - Buat `Client` dengan intents dari config.
   - Panggil `loadCommands` dan `loadEvents`.
   - Pasang penangan error level proses: `process.on('unhandledRejection')` dan `process.on('uncaughtException')`. Keduanya hanya mencatat ke logger. Juga dengarkan event `error` dan `warn` milik client.
   - `client.login(token)`.
2. **Router tombol:** buat folder `src/buttons/`. Setiap file mengekspor `prefix` (misal `ajak`) dan `execute(interaction)`. Folder ini dimuat dengan pola loader yang sama seperti Issue 1.3. Ini **penambahan dari struktur PRD**, dengan alasan supaya handler tombol yang harus bertahan setelah restart punya tempat yang jelas. Di Fase 1 folder ini masih kosong.
3. **Handler error terpusat** di `interactionCreate`:
   - Bungkus pemanggilan `execute` dengan try/catch.
   - Kalau error: `logger.error` lengkap dengan nama command, user ID, dan stack.
   - Balas user secara ephemeral: "Waduh, ada yang error. Coba lagi bentar ya."
   - **Penting:** cek dulu `interaction.replied` atau `interaction.deferred`. Kalau sudah, pakai `followUp`, karena `reply` kedua kali akan melempar error baru.
   - Pengiriman pesan error itu sendiri juga dibungkus try/catch, karena interaksi bisa sudah kedaluwarsa.
4. **Command hanya di server:** semua command didaftarkan supaya tidak bisa dipakai di DM. Di discord.js v14 baru caranya lewat `setContexts(InteractionContextType.Guild)`, karena `setDMPermission` sudah deprecated. Cek dokumentasi versi yang terpasang.

**Alasan desain:** satu titik tangkap error sesuai kebutuhan non-fungsional PRD ("bot tidak crash karena satu command error"). Router berbasis prefix membuat handler tombol tetap jalan meski bot di-restart, karena tidak bergantung pada collector di memori.

### Edge case
- Interaksi kedaluwarsa: Discord memberi waktu 3 detik untuk membalas pertama kali. Command yang lambat **wajib** memanggil `deferReply()` di awal.
- Error saat mengirim pesan error: tangkap, cukup dicatat di log.

### Kriteria selesai
- [ ] `npm start` menampilkan "Zare online sebagai ...".
- [ ] Command yang sengaja dibuat melempar error tidak mematikan bot, dan user mendapat pesan ramah.
- [ ] Router tombol siap pakai meski foldernya masih kosong.

### Cara uji manual
Buat command uji sementara yang melempar error, jalankan di Discord, pastikan bot tetap online dan pesan ramah muncul. **Hapus command uji itu setelahnya.**

---

## Issue 1.5: Script `deploy-commands`

### Tujuan
Mendaftarkan semua slash command ke server Reza supaya langsung muncul.

### Spesifikasi
- File: `src/deploy-commands.js`, dijalankan lewat `npm run deploy`.
- Mendaftarkan sebagai **guild command** (pakai `GUILD_ID`). Guild command langsung aktif, sedangkan global command butuh waktu propagasi.
- Output: "Berhasil mendaftarkan N command ke server."
- Flag `--clear` (opsional tapi disarankan) untuk menghapus semua guild command, berguna kalau ada command yang "nyangkut".

### Rencana implementasi
- Pakai `loadCommands()` dari Issue 1.3, lalu ambil `data.toJSON()` dari setiap command.
- Pakai kelas `REST` dan `Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID)` dengan method `put`. Ingat, `put` **mengganti seluruh daftar**, jadi command yang filenya dihapus otomatis ikut hilang dari Discord.
- Script ini berjalan terpisah dari bot dan **tidak** login sebagai client.

**Alasan desain:** deploy command dipisah dari startup bot. Kalau dijalankan setiap bot start, bot bisa kena rate limit Discord. Jalankan hanya saat ada perubahan definisi command (nama, opsi, deskripsi). Mengubah isi `execute` tidak butuh deploy ulang.

### Kriteria selesai
- [ ] `npm run deploy` mendaftarkan command, dan command muncul di Discord dalam beberapa detik.
- [ ] Mengetik `/` di server menampilkan command Zare.
- [ ] Error dari Discord (misal token salah) ditampilkan dengan pesan yang bisa dipahami, tanpa mencetak token.

---

## Issue 1.6: Command `/ping`

### Spesifikasi
- Kategori: `utility`.
- Balasan berisi dua angka:
  - **Latency bot**: waktu antara interaksi dibuat dan balasan Zare diterima Discord (roundtrip).
  - **Latency WebSocket**: `client.ws.ping`. Nilainya bisa `-1` sesaat setelah bot start. Kalau begitu, tampilkan "belum terukur".
- Contoh teks: "🏓 Pong! Bot: 120 ms · WebSocket: 45 ms".
- Balasan publik (bukan ephemeral).

### Rencana implementasi
- Balas dulu dengan "Ngukur...", ambil pesan balasannya, hitung selisih `createdTimestamp` pesan balasan dengan milik interaksi, lalu edit balasan dengan hasilnya.
- Cara mengambil pesan balasan berbeda antar versi discord.js (`fetchReply` lama vs `withResponse` baru). **Cek dokumentasi versi yang terpasang.**

### Kriteria selesai
- [ ] `/ping` membalas dengan dua angka latency.

---

## Issue 1.7: Command `/help`

### Spesifikasi
- Kategori: `utility`.
- Menampilkan embed berisi semua command, **dikelompokkan per kategori** (utility, member, mabar, music).
- Setiap baris: nama command dan deskripsinya. Subcommand ditampilkan juga, misal `/role tambah`, `/role hapus`.
- Command admin diberi tanda 🔒.
- Opsi `command` (opsional, autocomplete dari daftar command): kalau diisi, tampilkan detail satu command beserta semua opsinya.
- Balasan ephemeral, supaya channel tidak penuh.

### Rencana implementasi
- **Dibangun otomatis** dari `client.commands`, jangan tulis daftar manual. Jadi saat command baru ditambahkan, `/help` ikut ter-update.
- Kategori dibaca dari properti `category` yang diisi loader.
- Penanda admin: cek apakah command punya `default_member_permissions` di data-nya.
- Nama kategori ditampilkan lebih ramah lewat peta kecil, misal `mabar` jadi "🎮 Mabar".
- Perhatikan batas embed Discord: deskripsi maksimal 4096 karakter, maksimal 25 field, nilai field maksimal 1024 karakter. Kalau command makin banyak, pakai satu field per kategori.

### Kriteria selesai
- [ ] `/help` menampilkan semua command yang ada, dikelompokkan per kategori.
- [ ] `/help command:ping` menampilkan detail `/ping`.
- [ ] Menambah command baru otomatis muncul di `/help` tanpa mengedit file help.

---

## Issue 1.8 (Opsional): ESLint + Prettier

### Tujuan
Kode konsisten dan rapi untuk portofolio.

### Spesifikasi
- Dev dependency: `eslint` dan `prettier`. **Minta persetujuan dulu** sesuai aturan dependency.
- Script npm `lint` dan `format`.
- Aturan sederhana: rekomendasi bawaan ESLint, ditambah `no-unused-vars` sebagai error.

### Kriteria selesai
- [ ] `npm run lint` lolos tanpa error.

---

## Ringkasan Struktur Akhir Fase 1

```
src/
├── index.js
├── config.js              # baru (tidak ada di PRD): validasi .env + intents
├── deploy-commands.js
├── commands/utility/      # ping.js, help.js
├── events/                # ready.js (atau clientReady.js), interactionCreate.js
├── buttons/               # baru (tidak ada di PRD): handler tombol per prefix, masih kosong
└── lib/
    ├── logger.js
    └── loader.js          # baru: dipakai bot dan deploy-commands
```

Setelah fase ini selesai: **berhenti**, jelaskan setiap file ke Reza, dan pastikan `/ping` jalan di server.
