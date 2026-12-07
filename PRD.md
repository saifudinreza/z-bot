# PRD: Zare, Bot Asisten Server Discord

| | |
|---|---|
| **Nama bot** | Z Bot |
| **Pemilik** | Reza (zarekun) |
| **Application ID** | 1579458891551342632 |
| **Status** | Draft v1, 7 Des 2026 |
| **Folder project** | `z bot` |

---

## 1. Ringkasan

Zare adalah bot Discord pribadi untuk server Reza yang dipakai buat main **Mobile Legends** bareng teman-teman. Zare jadi asisten yang "tinggal" di server: bantu ngatur member, ngajak teman main lewat DM, muterin musik di voice channel, dan nanti bisa diperintah lewat suara.

## 2. Latar Belakang dan Masalah

- Ngajak teman mabar masih manual: chat satu-satu, nunggu balasan, nggak jelas siapa yang bisa ikut.
- Ngatur member (role, nickname, kick, timeout) harus buka menu Server Settings di HP, ribet pas lagi main.
- Bot musik pihak ketiga (Jockie Music dll.) kadang down, antre, atau terbatas. Discord juga **tidak mengizinkan bot menjalankan slash command bot lain**, jadi Zare tidak bisa "menyuruh" Jockie. Solusinya Zare punya fitur musik sendiri.

## 3. Tujuan

1. Satu bot untuk semua kebutuhan server: moderasi, ajak mabar, musik.
2. Semua bisa dikontrol dari HP lewat **slash command** (`/...`), dan di fase lanjut lewat **suara**.
3. Jadi project portofolio yang rapi: kode terstruktur, ada README, bisa di-deploy 24 jam.

### Bukan tujuan (untuk sekarang)
- Dipakai di banyak server publik (Zare hanya untuk server Reza, di bawah 100 server, tidak perlu verifikasi).
- Dashboard web (mungkin nanti).
- Mengontrol bot musik lain.

## 4. Pengguna

| Peran | Siapa | Bisa apa |
|---|---|---|
| **Owner/Admin** | Reza dan admin server | Semua command, termasuk moderasi |
| **Member** | Teman-teman di server | Musik, ajak mabar, lihat info |
| **Target DM** | Member yang diajak main | Terima DM, jawab lewat tombol |

## 5. Cara Penggunaan (Alur Utama)

### 5.1 Ngajak mabar
1. Reza ketik `/ajak teman:@Budi @Andi mode:Rank jam:20.00` di channel server.
2. Zare kirim DM ke Budi dan Andi: "Reza ngajak mabar Rank jam 20.00, gas?" dengan tombol **Gas**, **Nanti**, **Nggak bisa**.
3. Jawaban mereka otomatis dilaporkan balik ke channel: "Budi: Gas, Andi: Nggak bisa".
4. Kalau DM seseorang tertutup, Zare mention orang itu di channel sebagai gantinya.

### 5.2 Muter musik
1. Masuk voice channel.
2. Ketik `/play lagu:judul lagu`. Zare ikut masuk voice dan muter lagu.
3. Atur pakai `/skip`, `/pause`, `/queue`, `/stop`, dst.

### 5.3 Ngatur member
1. Admin ketik misalnya `/role tambah member:@Budi role:@Squad`.
2. Untuk aksi berat (kick, ban) Zare minta konfirmasi lewat tombol dulu.
3. Semua aksi moderasi dicatat di channel log (misal `#zare-log`).

### 5.4 Perintah suara (fase lanjut)
1. Di voice channel, bilang "**Zare**, putar lagu X" atau "Zare, skip".
2. Zare mengenali kata panggilan, mengubah suara jadi teks, lalu menjalankan command yang sama dengan slash command.

## 6. Fitur dan Kebutuhan

Prioritas: **P0** wajib di versi pertama, **P1** penting, **P2** nanti.

### F1. Inti Bot (P0)
| Command | Fungsi |
|---|---|
| (otomatis) | Bot online, log "Zare online" di terminal |
| `/ping` | Cek bot hidup + latency |
| `/help` | Daftar semua command dan cara pakainya |

Kebutuhan:
- Command handler otomatis: setiap file di `src/commands/` terbaca tanpa daftar manual.
- Script `deploy-commands.js` untuk mendaftarkan slash command ke server (pakai `GUILD_ID`, biar langsung muncul).
- Semua error ditangkap; user dapat pesan ramah, detail error masuk log.

### F2. Manajemen Member (P0)
| Command | Fungsi | Akses |
|---|---|---|
| `/member info @user` | Lihat info: tanggal gabung, role, status | Semua |
| `/member list [role]` | Daftar member, bisa filter per role | Admin |
| `/role tambah @user @role` | Tambah role | Admin |
| `/role hapus @user @role` | Hapus role | Admin |
| `/nick @user nama` | Ganti nickname | Admin |
| `/timeout @user durasi [alasan]` | Bisukan sementara | Admin |
| `/kick @user [alasan]` | Keluarkan (pakai konfirmasi) | Admin |
| `/ban @user [alasan]` | Ban (pakai konfirmasi) | Admin |
| `/unban user_id` | Buka ban | Admin |
| `/invite [durasi] [max_pakai]` | Buat link undangan | Admin |

Catatan "CRUD": bot tidak bisa membuat akun member. **Create** = buat link invite, **Read** = info/list, **Update** = role/nick/timeout, **Delete** = kick/ban.

Kebutuhan:
- Command admin dikunci pakai `setDefaultMemberPermissions` + cek ulang di kode.
- Zare menolak mengatur member yang role-nya lebih tinggi dari role Zare atau dari role pemberi perintah.
- Setiap aksi tercatat di channel log.

### F3. Ajak Mabar (P0)
| Command | Fungsi |
|---|---|
| `/ajak teman:@a @b [mode] [jam] [pesan]` | DM ajakan dengan tombol jawaban |
| `/squad simpan nama @a @b @c` | Simpan grup teman langganan |
| `/squad ajak nama` | Ajak satu squad sekaligus |
| `/lobby [mode] [slot=5]` | Buat pengumuman lobby di channel, member klik tombol "Ikut" sampai slot penuh |
| `/dm off` / `/dm on` | Member bisa berhenti/mulai terima DM ajakan dari Zare |

Kebutuhan:
- Mode pilihan: Classic, Rank, Brawl, Custom.
- Tombol jawaban: Gas, Nanti (15 menit lagi diingatkan), Nggak bisa.
- Rekap jawaban otomatis di channel asal.
- Batas anti-spam: maksimal 1 ajakan ke orang yang sama per 10 menit, dan maksimal 10 orang per ajakan (DM massal bisa bikin bot kena flag Discord).
- Hormati `/dm off` dan DM yang tertutup (fallback mention di channel).
- (P2) Tampilkan siapa yang sedang online pakai Presence Intent. Status "main Mobile Legends" sering tidak terdeteksi kalau main dari HP, jadi jangan dijadikan syarat.

### F4. Musik (P1)
| Command | Fungsi |
|---|---|
| `/play lagu` | Cari dan putar (atau masukkan ke antrean) |
| `/skip`, `/pause`, `/resume`, `/stop` | Kontrol |
| `/queue` | Lihat antrean |
| `/nowplaying` | Lagu yang sedang diputar + progress |
| `/volume 0-100` | Atur volume |
| `/loop [off/lagu/antrean]` | Ulang |
| `/leave` | Zare keluar voice |

Kebutuhan:
- User harus ada di voice channel; Zare ikut ke channel user.
- Zare keluar otomatis kalau voice kosong lebih dari 3 menit.
- Pesan "Now playing" dengan tombol pause/skip/stop.
- Sumber musik: mulai dari sumber yang stabil (misal SoundCloud). YouTube sering berubah dan rawan diblokir, jadi diperlakukan sebagai opsional.

### F5. Asisten Suara (P2)
- Zare mendengarkan voice channel hanya saat diaktifkan dengan `/dengar on`, dan memberi tahu semua orang di channel bahwa ia sedang mendengarkan.
- Kata panggilan: "Zare".
- Suara diubah jadi teks (speech-to-text, misal Whisper atau Deepgram), lalu dicocokkan ke command yang ada: putar, skip, stop, ajak, dll.
- Rekaman suara tidak disimpan; hanya diproses lalu dibuang.

### F6. Fitur Nyusul (P2, ide)
- Pesan sambutan + auto role untuk member baru.
- Pengingat jadwal mabar rutin.
- Statistik: siapa paling sering ikut mabar.
- Integrasi Spotify atau kalender.

## 7. Teknologi

| Bagian | Pilihan |
|---|---|
| Runtime | Node.js LTS 22+ |
| Bahasa | JavaScript (CommonJS) dulu, bisa migrasi ke TypeScript nanti |
| Library Discord | `discord.js` v14 |
| Config | `dotenv` |
| Database | SQLite (`better-sqlite3`) untuk squad, setting DM, log |
| Musik | `discord-player` + extractor, `@discordjs/voice`, FFmpeg |
| Suara ke teks (F5) | Whisper API atau Deepgram |
| Hosting 24 jam | Ditentukan nanti (Render Background Worker, Railway, atau VPS). Sementara jalan di laptop. |

### Intents yang dipakai
`Guilds`, `GuildMembers`, `GuildPresences`, `GuildMessages`, `MessageContent`, `GuildVoiceStates`. Semua privileged intent sudah dinyalakan di Developer Portal.

### Environment variables (`.env`)
```
DISCORD_TOKEN=
CLIENT_ID=1579458891551342632
GUILD_ID=
LOG_CHANNEL_ID=
```
`.env` wajib masuk `.gitignore`. Token tidak boleh ditulis di kode atau di-commit.

## 8. Struktur Folder

```
z bot/
├── src/
│   ├── index.js              # entry point, login bot
│   ├── deploy-commands.js    # daftarkan slash command ke server
│   ├── commands/
│   │   ├── utility/          # ping, help
│   │   ├── member/           # member, role, nick, timeout, kick, ban, invite
│   │   ├── mabar/            # ajak, squad, lobby, dm
│   │   └── music/            # play, skip, queue, dst
│   ├── events/               # ready, interactionCreate, voiceStateUpdate
│   ├── lib/
│   │   ├── db.js             # koneksi SQLite
│   │   ├── logger.js         # kirim log ke channel + console
│   │   └── permissions.js    # helper cek hierarki role
│   └── voice/                # (F5) listener + speech-to-text
├── data/                     # file database (di-gitignore)
├── .env
├── .gitignore
├── package.json
├── PRD.md
└── README.md
```

## 9. Kebutuhan Non-Fungsional

- **Bahasa bot:** Bahasa Indonesia santai.
- **Respons:** command biasa membalas di bawah 3 detik; yang lama pakai `deferReply`.
- **Keamanan:** command admin terkunci; aksi berat pakai konfirmasi; token aman.
- **Privasi:** DM hanya dikirim atas perintah member; member bisa opt-out; suara tidak disimpan.
- **Keandalan:** bot tidak crash karena satu command error; reconnect otomatis.
- **Kualitas kode:** satu command satu file, nama jelas, ada README cara install dan run.

## 10. Rencana Pengerjaan

| Fase | Isi | Selesai kalau |
|---|---|---|
| **1** | F1 Inti: struktur folder, handler, `/ping`, `/help`, deploy-commands | `/ping` jalan di server |
| **2** | F2 Manajemen Member + channel log | Semua command member jalan, kick/ban pakai konfirmasi |
| **3** | F3 Ajak Mabar + SQLite | Teman dapat DM bertombol, rekap muncul di channel |
| **4** | F4 Musik | Bisa `/play`, antrean, skip, auto leave |
| **5** | Deploy 24 jam + README | Bot online tanpa laptop nyala |
| **6** | F5 Asisten Suara | "Zare, skip" berfungsi |
| **7** | F6 Fitur nyusul | Sesuai kebutuhan |

## 11. Risiko dan Batasan

| Risiko | Penanganan |
|---|---|
| Bot tidak bisa mengontrol bot musik lain | Zare punya fitur musik sendiri (F4) |
| Sumber musik (YouTube) sering berubah atau diblokir | Mulai dari sumber stabil, YouTube opsional |
| DM massal dianggap spam oleh Discord | Batas anti-spam di F3 |
| Role Zare di bawah role member | Role Zare ditaruh paling atas di Server Settings |
| Token bocor | Simpan di `.env`, kalau bocor langsung Reset Token |
| Hosting gratis sering tidur | Pilih hosting worker atau VPS di Fase 5 |

## 12. Catatan untuk Claude Code

- Kerjakan **per fase**, jangan loncat. Setelah tiap fase, berhenti dan jelaskan apa yang dibuat.
- Reza sedang belajar jadi fullstack developer: **jelaskan setiap file baru** (fungsinya dan alasan desainnya) secara singkat dalam Bahasa Indonesia.
- Jangan pernah membaca, menampilkan, atau meng-commit isi `.env`.
- Sebelum menambah dependency baru, sebutkan dulu apa dan kenapa.
- Uji setiap command di server sebelum lanjut fase berikutnya.
