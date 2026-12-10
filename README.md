<p align="center"><img src="media/avatar.png" alt="Logo Vexa" width="160"></p>

# Vexa

Bot asisten server Discord untuk mabar Mobile Legends: ngajak teman lewat DM, buka lobby, dan ngurus member langsung dari HP lewat slash command.

Bisa ditambahkan ke server mana saja. Slash command didaftarkan global, dan data tiap server (squad, jadwal, statistik, pengaturan) terpisah. Landing page: [vexa-bot.pages.dev](https://vexa-bot.pages.dev).

## Fitur

### 🎮 Mabar

| Command | Fungsi |
|---|---|
| `/ajak rank` · `classic` · `brawl` (misal `/ajak rank teman:@Budi @Andi jam:20.00`) | DM ajakan dengan tombol **Gas**, **Nanti**, **Nggak bisa**. Jawabannya direkap di channel. |
| `/squad simpan` · `ajak` · `list` · `hapus` | Simpan teman langganan, ajak sekaligus |
| `/lobby mode:Rank slot:5` | Pengumuman lobby dengan tombol **Ikut** |
| `/dm on` · `off` · `status` | Atur mau terima DM ajakan atau tidak. `off` juga menghentikan mention dari jadwal rutin. |
| `/jadwal tambah` · `list` · `hapus` | Pengumuman mabar rutin tiap malam Jumat, Sabtu, atau Minggu (maksimal 3 per orang) |
| `/stats top` · `aku` | Siapa paling rajin mabar, dan statistikmu |

Pilihan **Nanti** diingatkan 15 menit kemudian. Anti-spam: maksimal 10 orang per ajakan, 20 orang per 10 menit per pengajak, dan satu orang tidak bisa diajak lagi dalam 10 menit.

### 👥 Member (🔒 khusus admin, kecuali `/member info` dan `/online`)

| Command | Fungsi |
|---|---|
| `/member info` · `list` | Info satu member, atau daftar member |
| `/role tambah` · `hapus` | Atur role |
| `/nick` | Ganti atau reset nickname |
| `/timeout` | Bisukan sementara |
| `/kick`, `/ban`, `/unban` | Keluarkan atau buka ban (kick dan ban pakai konfirmasi) |
| `/invite` | Buat link undangan |
| `/online` | Siapa yang lagi online (bisa dipakai semua orang) |

Aksi moderasi dicatat di channel log yang diatur lewat `/setup log`.

### 🛠️ Umum

`/tanya` atau tag `@Vexa` (ngobrol dengan AI, lihat di bawah), `/ping` (cek bot hidup), `/help` (daftar command), dan 🔒 `/setup` (pesan sambutan, auto role member baru, channel jadwal mabar, channel log moderasi).

> Vexa tidak punya fitur musik. Untuk musik, pakai bot musik terpisah.

### 🤖 Ngobrol AI (opsional)

`/tanya pertanyaan:...`, atau tag `@Vexa` diikuti pertanyaan (balas pesan Vexa juga bisa). Memakai paket gratis [Groq](https://console.groq.com/): isi `GROQ_API_KEY` di `.env`, lalu restart bot dan jalankan `npm run deploy`.

- Maksimal 8 pertanyaan per orang per 10 menit.
- Vexa mengingat 4 tanya-jawab terakhir per channel selama 10 menit.
- **Privasi:** pertanyaan, nama tampilan penanya, dan ingatan singkat tadi dikirim ke Groq. Pesan lain di server tidak dibaca.

## Tech stack

| Teknologi | Alasan |
|---|---|
| Node.js 22+ (JavaScript, CommonJS) | Ekosistem bot Discord paling lengkap |
| discord.js v14 | Library Discord yang paling umum dipakai |
| SQLite lewat `better-sqlite3` | Satu file, tanpa server database, cukup untuk satu server |
| dotenv | Rahasia disimpan di `.env`, bukan di kode |

## Prasyarat

- [Node.js](https://nodejs.org/) 22 atau lebih baru
- Git
- Akun Discord dan server yang kamu kelola

## Setup bot di Discord Developer Portal

1. Buka [Developer Portal](https://discord.com/developers/applications) → **New Application**.
2. Di halaman **General Information**, salin **Application ID** (ini `CLIENT_ID`).
3. Di halaman **Bot**:
   - Klik **Reset Token**, lalu salin tokennya (ini `DISCORD_TOKEN`). Token = kata sandi bot, jangan dibagikan.
   - Nyalakan **Server Members Intent** dan **Presence Intent**.
4. Undang bot dengan URL berikut (ganti `CLIENT_ID`):

   ```
   https://discord.com/oauth2/authorize?client_id=CLIENT_ID&scope=bot+applications.commands&permissions=1374792272903
   ```

   Izin yang diminta: View Channels, Send Messages, Send Messages in Threads, Embed Links, Read Message History, Create Invite, Manage Roles, Manage Nicknames, Kick Members, Ban Members, Timeout Members.
5. Di **Server Settings → Roles**, seret role Vexa ke **atas** role member yang mau diatur.

## Instalasi lokal

```bash
git clone https://github.com/saifudinreza/z-bot.git
cd z-bot
npm install
cp .env.example .env     # lalu isi nilainya
npm run deploy           # daftarkan slash command (global, semua server)
npm start
```

Perintah lain: `npm run dev` (restart otomatis saat file berubah) dan `npm test`.

## Variabel `.env`

| Variabel | Wajib | Cara mendapatkan |
|---|---|---|
| `DISCORD_TOKEN` | Ya | Developer Portal → Bot → Reset Token |
| `CLIENT_ID` | Ya | Developer Portal → General Information → Application ID |
| `GUILD_ID` | Tidak | Hanya untuk menghapus command lama yang dulu didaftarkan per server, supaya tidak dobel. |
| `LOG_CHANNEL_ID` | Tidak | Klik kanan channel log → **Copy Channel ID**. Cadangan untuk server pemilik channel itu saja. Server lain pakai `/setup log`. Kalau tidak ada keduanya, log hanya ke console. |
| `GROQ_API_KEY` | Tidak | [console.groq.com/keys](https://console.groq.com/keys). Kosong = fitur ngobrol AI mati. |
| `GROQ_MODEL` | Tidak | Ganti model AI. Default `openai/gpt-oss-120b`. |

Untuk memunculkan menu **Copy ID**, nyalakan **User Settings → Advanced → Developer Mode**.

`.env.example` sudah berisi `CLIENT_ID` milik pemilik repo. Kalau pakai bot sendiri, ganti dengan punyamu.

Jangan pernah commit `.env`. Kalau token bocor, langsung **Reset Token**.

## Struktur folder

```
src/
├── index.js            # entry point: muat semua, login, shutdown
├── deploy-commands.js  # daftarkan slash command
├── commands/           # satu file per command, dikelompokkan per kategori
├── buttons/            # handler tombol (dipilih dari awalan customId)
├── events/             # event Discord
├── services/           # logika fitur dan penjadwal (pengingat, backup)
├── repositories/       # query database
└── lib/                # alat bantu: database, logger, izin, konfirmasi, dll.
data/                   # database dan backup (tidak masuk git)
deploy/                 # file service systemd
test/                   # test tanpa koneksi ke Discord
```

## Arsitektur singkat

```
Discord ──► events/interactionCreate ──► commands/ atau buttons/
                                              │
                                              ▼
                                          services/ ──► repositories/ ──► SQLite
```

File command dibuat tipis: baca input, panggil service, balas. Logika yang sama bisa dipakai dari tombol. Command baru cukup ditaruh di `src/commands/<kategori>/`, tidak perlu didaftarkan manual (tapi jalankan `npm run deploy`).

## Deploy 24 jam (VPS Linux + systemd)

Bot harus jalan terus dan database-nya harus tersimpan di disk, jadi dipakai VPS (Ubuntu LTS), bukan serverless atau web service gratis yang tidur. Penyedia VPS bebas; Oracle Cloud dan Google Cloud punya paket gratis (cek syarat terbarunya di situs mereka).

### 1. Amankan server

- Login pakai **SSH key**. Setelah yakin key-nya jalan, matikan login password:

  ```bash
  echo "PasswordAuthentication no" | sudo tee /etc/ssh/sshd_config.d/00-zare.conf
  sudo systemctl restart ssh
  ```

- Firewall hanya membuka SSH (bot tidak butuh port masuk):

  ```bash
  sudo ufw allow OpenSSH && sudo ufw enable
  ```

  Di Oracle Cloud, **jangan** pakai `ufw` di image bawaan mereka; atur lewat Security List di console.

- Update keamanan otomatis:

  ```bash
  sudo apt update && sudo apt install -y unattended-upgrades
  sudo dpkg-reconfigure -plow unattended-upgrades
  ```

### 2. Pasang Node.js 22 dan Git

Ikuti petunjuk [NodeSource](https://github.com/nodesource/distributions) untuk Node.js 22, lalu:

```bash
sudo apt install -y git build-essential python3
node -v    # harus v22 atau lebih
which node # harus /usr/bin/node (dipakai oleh zare.service)
```

### 3. Pasang bot

```bash
sudo useradd --system --create-home --shell /usr/sbin/nologin zare
sudo install -d -o zare -g zare /opt/zare
sudo -u zare -H git clone https://github.com/saifudinreza/z-bot.git /opt/zare
cd /opt/zare
sudo -u zare -H npm ci --omit=dev
sudo chmod 700 /opt/zare/data   # database hanya bisa dibaca user zare
```

Buat `.env` **langsung di server** (jangan kirim lewat chat atau commit):

```bash
sudo -u zare cp .env.example .env
sudo chmod 600 .env
sudo -u zare nano .env
sudo -u zare -H npm run deploy
```

### 4. Jalankan sebagai service

```bash
sudo cp /opt/zare/deploy/zare.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now zare
systemctl status zare
```

Service ini menyala otomatis saat server boot dan restart 10 detik setelah crash.

### 5. Log

```bash
journalctl -u zare -f
```

Batasi ukuran log:

```bash
sudo mkdir -p /etc/systemd/journald.conf.d
printf '[Journal]\nSystemMaxUse=200M\n' | sudo tee /etc/systemd/journald.conf.d/size.conf
sudo systemctl restart systemd-journald
```

### Update bot

```bash
cd /opt/zare
sudo systemctl stop zare
sudo -u zare -H git pull
sudo -u zare -H npm ci --omit=dev
sudo -u zare -H npm run deploy   # hanya kalau definisi command berubah
sudo systemctl start zare
```

Kalau `deploy/zare.service` berubah, salin ulang dan jalankan `sudo systemctl daemon-reload`.

Jangan jalankan bot di laptop dan di server bersamaan dengan token yang sama: setiap command akan diproses dua kali.

## Backup database

Bot membuat satu backup per hari di `data/backups/zare-YYYY-MM-DD.db` (tanggal WIB) dan menyimpan 7 yang terakhir.

Backup ini ada di disk yang sama, jadi sesekali salin ke komputer lain.

Memulihkan backup di server (lihat daftarnya dengan `sudo ls /opt/zare/data/backups`):

```bash
cd /opt/zare
sudo systemctl stop zare
# Pindahkan database lama beserta file -wal dan -shm-nya. Kalau -wal lama tertinggal,
# database hasil pemulihan bisa rusak.
sudo -u zare mkdir -p data/sebelum-restore
sudo sh -c 'mv data/zare.db* data/sebelum-restore/'
sudo -u zare cp data/backups/zare-YYYY-MM-DD.db data/zare.db
sudo systemctl start zare
```

## Troubleshooting

| Masalah | Solusi |
|---|---|
| Windows: `npm install` / `npm ci` gagal di `node-gyp` | Pakai `npm ci --ignore-scripts`. `better-sqlite3` sudah membawa binary siap pakai, jadi tidak perlu compile. |
| Slash command tidak muncul | Jalankan `npm run deploy`, tunggu beberapa menit (command global butuh waktu menyebar), lalu restart aplikasi Discord |
| "Missing Permissions" | Cek izin role Vexa, dan pastikan posisinya di atas role target |
| Bot langsung mati: `... belum diisi di .env` | Isi variabel yang disebut |
| Login gagal | Token salah atau sudah di-reset |
| Error "disallowed intents" | Nyalakan **Server Members Intent** dan **Presence Intent** di Developer Portal |
| DM ajakan tidak sampai | Orangnya menutup DM atau `/dm off`. Vexa me-mention dia di channel sebagai gantinya. |
| Service tidak jalan | `journalctl -u zare -n 50` |

## Lisensi dan kredit

[MIT](LICENSE) © Saifudin Reza (zarekun). Dibangun dengan [discord.js](https://discord.js.org/), [better-sqlite3](https://github.com/WiseLibs/better-sqlite3), dan [dotenv](https://github.com/motdotla/dotenv). Sebagian kode dibantu Claude Code.
