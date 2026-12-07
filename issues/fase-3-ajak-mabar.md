# Fase 3: Ajak Mabar (F3, P0)

**Target fase:** Reza bisa mengajak teman main lewat DM bertombol, menyimpan squad langganan, membuat lobby di channel, dan member bisa menolak DM ajakan.

**Selesai kalau:** teman menerima DM bertombol, jawabannya terekap otomatis di channel asal, dan semua itu tetap berfungsi setelah bot di-restart.

**Prasyarat:** Fase 1 selesai. Fase 2 dipakai untuk logger dan helper paginasi.

| Issue | Judul | Estimasi |
|---|---|---|
| 3.1 | Database SQLite dan migrasi | Sedang |
| 3.2 | Repository data mabar | Sedang |
| 3.3 | Service ajakan (`inviteService`) | Besar |
| 3.4 | `/ajak` | Sedang |
| 3.5 | Handler tombol jawaban DM | Sedang |
| 3.6 | Pengingat "Nanti" (15 menit) | Sedang |
| 3.7 | `/dm off` / `/dm on` | Kecil |
| 3.8 | `/squad` | Sedang |
| 3.9 | `/lobby` | Besar |

Urutan: 3.1 → 3.2 → 3.7 → 3.3 → 3.4 → 3.5 → 3.6 → 3.8 → 3.9.

---

## Keputusan Desain Penting (baca dulu)

1. **Semua state disimpan di SQLite, bukan di memori.** Ajakan, jawaban, pengingat, dan lobby harus tetap jalan walaupun bot restart. Karena itu tombol DM dan lobby **tidak memakai collector**. Tombol diproses lewat router tombol (`src/buttons/`, dari Issue 1.4) dengan ID data di `customId`.
2. **Opsi `teman` adalah teks, bukan opsi user.** Satu opsi user di slash command hanya menampung satu orang. Supaya format PRD `/ajak teman:@Budi @Andi` tetap bisa dipakai, opsi `teman` bertipe **string**. User mengetik beberapa mention, lalu Zare mengambil ID-nya dengan regex.
3. **Logika ajakan ditaruh di service** (`src/services/inviteService.js`), bukan di file command. `/ajak`, `/squad ajak`, dan nanti perintah suara (Fase 6) memanggil fungsi yang sama.
4. **DM dikirim satu per satu dengan jeda**, bukan sekaligus (`Promise.all`). Ini mengurangi risiko kena rate limit dan dianggap spam oleh Discord.

---

## Issue 3.1: Database SQLite dan migrasi

### Tujuan
Koneksi database yang siap pakai, dengan skema yang bisa berkembang tanpa menghapus data.

### Spesifikasi
- Dependency baru: **`better-sqlite3`**. Alasannya: API sinkron yang sederhana, cepat, dan cocok untuk satu proses bot. **Sebutkan dulu ke Reza sebelum instal.** Paket ini *native module*. Biasanya sudah ada prebuilt untuk Node 22 di Windows, tapi kalau instalasi gagal, laporkan errornya (mungkin butuh build tools) dan jangan coba-coba ganti library.
- File database: `data/zare.db` (folder `data/` sudah di-gitignore).

### Rencana implementasi
- **`src/lib/db.js`:**
  - Membuka koneksi **satu kali** dan mengekspor instance-nya (singleton).
  - Membuat folder `data/` kalau belum ada.
  - Mengaktifkan pragma: `journal_mode = WAL` (lebih tahan crash dan lebih cepat) dan `foreign_keys = ON` (SQLite mematikannya secara default).
  - Menjalankan migrasi saat dibuka.
  - Fungsi `close()` untuk shutdown yang rapi (dipakai di Fase 5).
- **Migrasi:**
  - Simpan versi skema di `PRAGMA user_version`.
  - Daftar migrasi berupa array berurutan, misal di `src/lib/migrations.js`. Setiap item berisi SQL untuk naik ke versi berikutnya.
  - Saat start, jalankan migrasi yang versinya lebih tinggi dari `user_version`, masing-masing **di dalam transaksi**.
  - Migrasi yang sudah dirilis **tidak boleh diedit**. Perubahan skema selalu ditambahkan sebagai migrasi baru.

**Alasan desain:** tanpa migrasi, mengubah skema berarti menghapus database dan kehilangan squad yang sudah tersimpan. `user_version` adalah cara bawaan SQLite, jadi tidak perlu library ORM atau migrasi tambahan.

### Skema (migrasi versi 1)

| Tabel | Kolom | Catatan |
|---|---|---|
| `dm_settings` | `user_id` (PK), `dm_enabled` (0/1), `updated_at` | Tidak ada baris berarti DM aktif |
| `squads` | `id` (PK auto), `guild_id`, `owner_id`, `name`, `created_at` | UNIQUE(`guild_id`, `owner_id`, `name`) |
| `squad_members` | `squad_id` (FK → squads, ON DELETE CASCADE), `user_id` | PK(`squad_id`, `user_id`) |
| `invites` | `id` (PK auto), `guild_id`, `channel_id`, `inviter_id`, `mode`, `time_text`, `message`, `recap_message_id`, `created_at`, `expires_at` | Satu baris per `/ajak` |
| `invite_targets` | `invite_id` (FK → invites, CASCADE), `user_id`, `status`, `dm_message_id`, `responded_at`, `remind_at`, `reminded` (0/1) | PK(`invite_id`, `user_id`) |
| `lobbies` | `id` (PK auto), `guild_id`, `channel_id`, `message_id`, `host_id`, `mode`, `time_text`, `slots`, `status`, `created_at` | `status`: `open`/`full`/`closed` |
| `lobby_members` | `lobby_id` (FK → lobbies, CASCADE), `user_id`, `joined_at` | PK(`lobby_id`, `user_id`) |

Nilai `invite_targets.status`:

| Status | Arti |
|---|---|
| `pending` | DM terkirim, belum dijawab |
| `gas` | Ikut |
| `nanti` | Minta diingatkan 15 menit lagi |
| `tidak` | Nggak bisa |
| `dm_closed` | DM tertutup, di-mention di channel sebagai gantinya |
| `dm_off` | Member memilih `/dm off`, di-mention di channel sebagai gantinya |
| `cooldown` | Sudah diajak kurang dari 10 menit lalu, dilewati |

Index yang disarankan: `invite_targets(user_id)` untuk cek cooldown, dan `invite_targets(status, remind_at)` untuk pengingat.

Waktu disimpan sebagai **Unix timestamp dalam milidetik** (integer), supaya gampang dibandingkan.

**Keputusan:** squad bersifat **per pemilik**. Setiap orang punya squad-nya sendiri, jadi "Squad Malam" milik Reza tidak bentrok dengan "Squad Malam" milik Budi.

### Kriteria selesai
- [ ] Bot start membuat `data/zare.db` dengan semua tabel.
- [ ] Restart bot tidak menjalankan ulang migrasi yang sudah jalan.
- [ ] Foreign key aktif: menghapus squad otomatis menghapus anggotanya.

---

## Issue 3.2: Repository data mabar

### Tujuan
Semua query SQL berkumpul di satu lapisan. Command dan service tidak menulis SQL sendiri.

### Spesifikasi
Folder `src/repositories/`, satu file per domain:
- `dmSettingsRepo.js`: `isDmEnabled(userId)`, `setDmEnabled(userId, enabled)`.
- `squadRepo.js`: `create`, `findByName`, `listByOwner`, `delete`, `setMembers`, `searchNames` (untuk autocomplete).
- `inviteRepo.js`: `createInvite`, `addTarget`, `updateTargetStatus`, `getInvite`, `getTargets`, `lastInvitedAt(userId)`, `getDueReminders(now)`, `markReminded`, `setRecapMessageId`.
- `lobbyRepo.js`: `create`, `get`, `join`, `leave`, `listMembers`, `setStatus`, `setMessageId`.

### Rencana implementasi
- **Selalu pakai prepared statement dengan parameter** (`?` atau `@nama`). **Dilarang** menyusun SQL dengan menggabungkan string input user, karena rawan SQL injection.
- Prepare statement **sekali** di level modul, lalu pakai ulang. Ini lebih cepat daripada prepare setiap kali dipanggil.
- Operasi yang terdiri dari beberapa langkah (misal "cek slot lalu tambah member lobby", atau "buat squad lalu isi anggotanya") dibungkus `db.transaction(...)`.

**Alasan desain:** memisahkan SQL dari logika membuat kode lebih mudah dibaca dan diganti. Pola ini (repository) umum dipakai di aplikasi backend.

### Kriteria selesai
- [ ] Tidak ada SQL di folder `commands/`, `buttons/`, atau `services/`.
- [ ] Semua query memakai parameter.

---

## Issue 3.3: Service ajakan (`src/services/inviteService.js`)

### Tujuan
Satu fungsi inti untuk mengirim ajakan, dipakai oleh `/ajak`, `/squad ajak`, dan Fase 6.

### Spesifikasi
Fungsi utama `sendInvites({ guild, channel, inviter, targetIds, mode, timeText, message })`. Hasilnya: invite ID dan daftar status per target.

Alur:
1. **Bersihkan target:** hapus duplikat, hapus diri sendiri, hapus bot, hapus ID yang bukan member server ini (cek lewat fetch member).
2. **Validasi jumlah:** minimal 1, **maksimal 10** target (batas anti-spam PRD). Kalau lebih, tolak seluruhnya dengan pesan "Maksimal 10 orang per ajakan." Jangan potong diam-diam.
3. Buat baris `invites` dengan `expires_at` = sekarang + **3 jam**.
4. Untuk setiap target, **satu per satu**:
   - Kalau `dm_enabled` = 0 → status `dm_off`.
   - Kalau target pernah diajak (oleh siapa pun) kurang dari **10 menit** lalu → status `cooldown`.
   - Selain itu, kirim DM (format di bawah):
     - Berhasil → status `pending`, simpan `dm_message_id`.
     - Gagal karena DM tertutup → status `dm_closed`. Error Discord kode **50007** ("Cannot send messages to this user") bukan error sistem, jadi jangan dicatat sebagai error.
     - Gagal karena alasan lain → catat `logger.error`, status `dm_closed`.
   - Jeda sekitar **1 detik** sebelum target berikutnya.
5. Kirim **pesan rekap** ke channel asal dan simpan `recap_message_id`.
6. Kembalikan hasilnya.

**Format DM** (embed):
- Judul: "🎮 Ajakan Mabar!"
- Isi: "**Reza** ngajak kamu mabar **Rank** jam **20.00**. Gas?" ditambah pesan tambahan kalau ada.
- Footer: "Dari server <nama server> · Nggak mau diajak lewat DM? Ketik /dm off di server."
- Tombol: **Gas** (hijau), **Nanti** (biru), **Nggak bisa** (merah).
- `customId`: `ajak:jawab:<inviteId>:gas` / `...:nanti` / `...:tidak`.

**Format rekap di channel** (embed, satu pesan yang **diedit** setiap ada jawaban, bukan pesan baru):
- Judul: "🎮 Ajakan mabar dari Reza: Rank, 20.00"
- Daftar per target dengan ikon: ✅ Gas · ⏰ Nanti · ❌ Nggak bisa · ⏳ Belum jawab · 📵 DM tertutup / DM off · 🕒 Baru diajak (dilewati).
- Ringkasan: "2 gas · 1 nanti · 1 belum jawab".
- Target berstatus `dm_closed` atau `dm_off` **di-mention di konten pesan** (bukan di embed, karena mention di embed tidak memicu notifikasi), misal "@Andi, kamu diajak mabar nih!". Atur `allowedMentions` supaya **hanya** user tersebut yang ter-ping.

**Fungsi tambahan:** `renderRecap(inviteId)` untuk membuat ulang embed rekap dari data database. Fungsi ini dipakai saat ada jawaban baru (Issue 3.5).

### Edge case
- Semua target ter-skip (cooldown atau dm_off semua) → rekap tetap dikirim agar pengajak tahu alasannya.
- Pesan rekap sudah dihapus orang saat akan diedit → kirim pesan rekap baru, lalu update `recap_message_id`.
- Zare tidak punya izin kirim pesan di channel asal → catat warning. Ajakan tetap jalan.

### Kriteria selesai
- [ ] Batas 10 orang dan cooldown 10 menit berjalan.
- [ ] DM tertutup dan `/dm off` ditangani dengan fallback mention.
- [ ] Hanya ada **satu** pesan rekap per ajakan, dan pesan itu diedit, bukan ditambah.

---

## Issue 3.4: `/ajak`

### Spesifikasi
- Opsi:
  - `teman` (string, wajib): satu atau lebih mention, misal `@Budi @Andi`.
  - `mode` (pilihan, opsional, default Classic): Classic, Rank, Brawl, Custom.
  - `jam` (string, opsional, maksimal 20 karakter, default "sekarang"): teks bebas seperti "20.00" atau "habis maghrib".
  - `pesan` (string, opsional, maksimal 200 karakter).
- Alur: `deferReply` ephemeral (pengiriman DM bisa makan beberapa detik) → ambil ID dari `teman` → panggil `inviteService.sendInvites` → balas ephemeral ringkasan: "Ajakan terkirim ke 2 orang. 1 orang DM-nya tertutup, sudah di-mention di channel."
- Kalau `teman` tidak mengandung mention yang valid → "Tag temannya pakai @ ya, contoh: `@Budi @Andi`."

### Rencana implementasi
- Ambil ID dengan regex untuk format mention user Discord, yaitu `<@ID>` atau `<@!ID>`. Abaikan mention role dan channel.
- File command hanya parsing dan pemanggilan service. Tidak ada logika lain di sini.

### Kriteria selesai
- [ ] `/ajak teman:@A @B mode:Rank jam:20.00` mengirim DM ke A dan B, dan rekap muncul di channel.
- [ ] Input tanpa mention ditolak dengan contoh yang benar.

---

## Issue 3.5: Handler tombol jawaban DM

### Tujuan
Memproses klik Gas, Nanti, atau Nggak bisa dari DM, lalu memperbarui rekap di channel.

### Spesifikasi
- File: `src/buttons/ajak.js` dengan prefix `ajak`.
- Alur saat tombol diklik:
  1. Baca `inviteId` dan jawaban dari `customId`.
  2. Ambil data invite. Kalau tidak ada → "Ajakan ini sudah nggak ada."
  3. Pastikan yang klik adalah target ajakan itu (keamanan dasar).
  4. Kalau sudah lewat `expires_at` → "Ajakan ini sudah kedaluwarsa." Nonaktifkan tombolnya.
  5. Update status. Kalau jawabannya `nanti`, isi `remind_at` = sekarang + 15 menit dan `reminded` = 0.
  6. **Update pesan DM:** tampilkan jawaban yang dipilih, misal "Kamu jawab: ✅ Gas". Tombol **tetap aktif** supaya user bisa mengganti jawaban. Jawaban terakhir yang dihitung.
  7. **Edit pesan rekap** di channel asal lewat `renderRecap`.
  8. (Opsional) Kalau jawabannya "Gas", kirim notifikasi singkat ke pengajak di channel rekap. Atau cukup lewat rekap saja, supaya tidak spam. Pilih yang kedua kecuali Reza minta lain.

### Rencana implementasi
- Interaksi di DM tidak punya `interaction.guild`. Data server dan channel diambil dari tabel `invites`.
- Pakai `interaction.update(...)` untuk mengubah pesan DM, karena itu sudah termasuk membalas interaksi. Proses edit rekap di channel dilakukan **setelahnya** dan dibungkus try/catch sendiri, supaya kegagalan edit rekap tidak membuat klik user dianggap gagal.

### Kriteria selesai
- [ ] Klik tombol di DM langsung memperbarui DM dan rekap di channel.
- [ ] Restart bot, lalu klik tombol DM lama: tetap berfungsi.
- [ ] Mengganti jawaban (Nanti lalu Gas) memperbarui rekap.

---

## Issue 3.6: Pengingat "Nanti" (15 menit)

### Spesifikasi
- 15 menit setelah target menjawab "Nanti", Zare mengirim DM baru: "⏰ Jadi ikut mabar sama Reza? (Rank, 20.00)", dengan tombol Gas dan Nggak bisa. Tidak ada tombol Nanti lagi, supaya tidak berulang tanpa akhir.
- Pengingat hanya dikirim **sekali**.
- Pengingat tidak dikirim kalau ajakan sudah kedaluwarsa, atau target sudah mengganti jawaban sebelum 15 menit.

### Rencana implementasi
- **Penjadwal sederhana** di `src/services/reminderScheduler.js`:
  - Dijalankan saat bot ready, memakai `setInterval` setiap **30 detik**.
  - Setiap tick: ambil semua target dengan status `nanti`, `remind_at` <= sekarang, dan `reminded` = 0. Kirim DM, lalu set `reminded` = 1.
  - Tandai `reminded` **sebelum** atau segera setelah DM terkirim, supaya tidak terkirim dua kali kalau tick berikutnya datang cepat.
  - Simpan handle interval-nya supaya bisa dihentikan saat shutdown (Fase 5).
- Karena datanya di database, pengingat yang jatuh tempo saat bot mati akan **tetap terkirim** begitu bot hidup lagi. Ini alasan utama tidak memakai `setTimeout` per pengingat.
- Tidak perlu library cron untuk ini.

### Kriteria selesai
- [ ] Jawab "Nanti" → 15 menit kemudian (toleransi ±30 detik) DM pengingat datang.
- [ ] Matikan bot setelah klik "Nanti", hidupkan lagi 20 menit kemudian → pengingat tetap terkirim.

**Tips uji:** buat durasi pengingat bisa diatur lewat konstanta, lalu set sementara ke 1 menit saat menguji. **Kembalikan ke 15 menit** sebelum issue ditutup.

---

## Issue 3.7: `/dm off` / `/dm on`

### Spesifikasi
- Subcommand: `off`, `on`, `status`.
- `off` → "Oke, kamu nggak akan dapat DM ajakan dari Zare lagi. Kalau ada yang ngajak, kamu di-mention di channel aja."
- `on` → "Siap, DM ajakan aktif lagi."
- `status` → menampilkan pengaturan saat ini.
- Semua balasan ephemeral.
- Bisa dipakai semua member.

### Kriteria selesai
- [ ] Setelah `/dm off`, ajakan ke user tersebut berstatus `dm_off` dan user di-mention di channel, bukan di-DM.

---

## Issue 3.8: `/squad`

### Spesifikasi
| Subcommand | Opsi | Perilaku |
|---|---|---|
| `simpan` | `nama` (maks. 30), `anggota` (string mention, maks. 10) | Buat squad baru. Kalau nama sudah ada → tanya mau ditimpa (pakai helper konfirmasi Fase 2). |
| `ajak` | `nama` (autocomplete), `mode`, `jam`, `pesan` | Ajak semua anggota squad lewat `inviteService` |
| `list` | - | Daftar squad milik sendiri beserta anggotanya |
| `hapus` | `nama` (autocomplete) | Hapus squad (tanpa konfirmasi, karena tidak merusak data server) |

- Nama squad tidak membedakan huruf besar dan kecil saat dicari ("Malam" sama dengan "malam"). Simpan nama dalam bentuk aslinya, bandingkan dalam huruf kecil.
- Autocomplete `nama` hanya menampilkan squad milik user yang mengetik, maksimal 25 hasil.
- Kalau ada anggota yang sudah keluar dari server, otomatis dilewati saat `ajak` dan disebutkan di balasan.

### Kriteria selesai
- [ ] Simpan, list, ajak, dan hapus jalan.
- [ ] Autocomplete hanya menampilkan squad sendiri.

---

## Issue 3.9: `/lobby`

### Spesifikasi
- Opsi: `mode` (pilihan, default Classic), `slot` (integer 2 sampai 10, default 5), `jam` (opsional).
- Zare mengirim pesan **publik** di channel:
  - Embed: "🎮 Lobby Rank, 20.00 · Host: Reza" dengan daftar peserta bernomor dan slot kosong, misal "3/5 slot".
  - Tombol: **Ikut** (hijau), **Keluar** (abu-abu), **Tutup** (merah, hanya untuk host).
- Host otomatis menjadi peserta pertama.
- Klik **Ikut**: kalau sudah ikut → ephemeral "Kamu udah ikut." Kalau penuh → ephemeral "Lobby penuh." Selain itu tambahkan peserta dan update embed.
- Saat slot **penuh**: status `full`, tombol Ikut dinonaktifkan, dan Zare mengirim pesan baru yang me-mention semua peserta: "Lobby penuh! Gas masuk game 🔥".
- Klik **Keluar**: peserta keluar. Kalau lobby tadinya penuh, status kembali `open` dan tombol Ikut aktif lagi. Host tidak bisa keluar; dia harus memakai Tutup.
- Klik **Tutup** (host saja): status `closed`, semua tombol nonaktif, embed ditandai "Ditutup".
- Lobby otomatis dianggap kedaluwarsa setelah **6 jam**. Klik tombol setelah itu dijawab "Lobby sudah ditutup."

### Rencana implementasi
- Handler tombol di `src/buttons/lobby.js`, dengan `customId` `lobby:ikut:<lobbyId>`, `lobby:keluar:<lobbyId>`, dan `lobby:tutup:<lobbyId>`.
- **Mencegah dua orang mengisi slot terakhir bersamaan:** jalankan cek jumlah peserta dan insert dalam **satu transaksi** `better-sqlite3`. Karena library-nya sinkron dan bot berjalan dalam satu proses, transaksi ini atomik.
- Pembuatan embed lobby dari data database dibuat dalam satu fungsi `renderLobby(lobbyId)`, dipakai oleh command dan handler tombol.

### Kriteria selesai
- [ ] Ikut, keluar, penuh, dan tutup berfungsi sesuai spesifikasi.
- [ ] Tombol tetap berfungsi setelah bot restart.
- [ ] Hanya host yang bisa menutup lobby.

---

## Ringkasan Struktur Akhir Fase 3

```
src/
├── commands/mabar/      # ajak.js, squad.js, lobby.js, dm.js
├── buttons/             # ajak.js, lobby.js
├── services/            # baru: inviteService.js, reminderScheduler.js
├── repositories/        # baru: dmSettingsRepo, squadRepo, inviteRepo, lobbyRepo
└── lib/
    ├── db.js
    └── migrations.js
data/zare.db             # di-gitignore
```

## Cara Uji Manual Fase 3

Butuh minimal 2 akun lain di server (akun alt atau teman).

1. `/ajak teman:@A @B mode:Rank jam:20.00` → A dan B dapat DM, dan rekap muncul di channel.
2. A klik Gas, B klik Nanti → rekap ter-update. 15 menit kemudian B mendapat pengingat.
3. Matikan DM dari server di akun A (Privacy Settings), lalu ajak lagi setelah 10 menit → A di-mention di channel.
4. Ajak A lagi dalam 10 menit → status "Baru diajak, dilewati".
5. Coba ajak 11 orang → ditolak.
6. `/dm off` dari akun B, lalu ajak B → B di-mention, bukan di-DM.
7. Restart bot, lalu klik tombol di DM lama → masih berfungsi.
8. `/lobby slot:2` → akun lain klik Ikut → penuh dan mention keluar. Klik Keluar → lobby terbuka lagi.

Setelah fase ini selesai: **berhenti** dan jelaskan ke Reza.
