# Fase 7: Fitur Nyusul (F6, P2)

**Target fase:** fitur tambahan sesuai kebutuhan server. Setiap issue di sini **berdiri sendiri** dan boleh dikerjakan dalam urutan apa pun, atau tidak dikerjakan sama sekali.

**Prasyarat:** Fase 3 (database dan repository). Fase 5 disarankan sudah selesai supaya fitur terjadwal berjalan 24 jam.

Spesifikasi di fase ini sengaja lebih ringkas, karena masih berupa ide. **Sebelum mengerjakan satu issue, konfirmasi dulu ke Reza** bahwa fitur itu memang diinginkan, dan perjelas detail yang ditandai ❓.

| Issue | Judul | Estimasi |
|---|---|---|
| 7.1 | Pengaturan server (`/setup`) | Kecil (fondasi untuk 7.2 dan 7.3) |
| 7.2 | Sambutan + auto role member baru | Kecil |
| 7.3 | Pengingat jadwal mabar rutin | Sedang |
| 7.4 | Statistik mabar | Sedang |
| 7.5 | Siapa yang online (Presence) | Kecil |
| 7.6 | Integrasi Spotify / kalender | Riset dulu |

---

## Issue 7.1: Pengaturan server (`/setup`)

### Tujuan
Tempat menyimpan pengaturan per server (channel sambutan, role otomatis, dll.) di database, supaya tidak perlu menambah variabel `.env` untuk setiap fitur baru.

### Spesifikasi
- Migrasi baru: tabel `guild_settings` dengan kolom `guild_id` (PK), `welcome_channel_id`, `welcome_message`, `auto_role_id`, `schedule_channel_id`, `updated_at`.
- Command `/setup` (admin, ManageGuild), dengan subcommand per pengaturan, misal `/setup sambutan channel:#welcome pesan:...` dan `/setup autorole role:@Member`. Plus `/setup lihat` untuk menampilkan semua pengaturan.
- Repository baru: `guildSettingsRepo.js`.

### Kriteria selesai
- [ ] Pengaturan tersimpan, tetap ada setelah restart, dan bisa dilihat lewat `/setup lihat`.

---

## Issue 7.2: Sambutan + auto role member baru

### Spesifikasi
- Event baru `guildMemberAdd` (butuh intent `GuildMembers`, sudah ada sejak Fase 2).
- Saat member baru masuk:
  - Kirim pesan sambutan ke channel yang diatur. Placeholder yang didukung: `{user}` (mention), `{server}` (nama server), `{jumlah}` (jumlah member). Contoh default: "Selamat datang {user} di {server}! Ketik `/help` buat lihat apa aja yang bisa aku bantu. 🎮"
  - Berikan role otomatis kalau sudah diatur. Validasi role lewat `checkRoleAction` dari Fase 2. Kalau role sudah tidak valid (dihapus, atau di atas Zare), catat warning ke log.
- Fitur ini nonaktif kalau pengaturannya kosong.
- ❓ Perlu DM sambutan juga? Disarankan **tidak**, karena DM tak diminta terasa seperti spam.

### Kriteria selesai
- [ ] Akun alt masuk server → pesan sambutan muncul dan role otomatis terpasang.

---

## Issue 7.3: Pengingat jadwal mabar rutin

### Spesifikasi
- Migrasi baru: tabel `schedules` dengan kolom `id`, `guild_id`, `channel_id`, `creator_id`, `days` (misal `"1,3,5"` untuk Senin, Rabu, Jumat), `time` (`"20:00"`), `mode`, `squad_id` (opsional), `message`, `active`, `last_run_date`.
- `/jadwal tambah hari:<pilihan> jam:<HH:MM> [mode] [squad] [pesan]`, `/jadwal list`, `/jadwal hapus id:<autocomplete>`.
- Pilihan hari dibuat sederhana: Setiap hari, Senin–Jumat, Sabtu–Minggu, atau satu hari tertentu. ❓ Tanyakan Reza apakah perlu kombinasi bebas.
- Saat waktunya tiba:
  - Kirim pengumuman ke channel: "⏰ Waktunya mabar Rank! @Squad, gas?", dan (opsional) **otomatis membuat lobby** (Fase 3) supaya orang bisa langsung klik Ikut.
  - Kalau ada `squad_id`: ❓ kirim ajakan DM lewat `inviteService`, atau cukup mention? Disarankan mention saja untuk menghindari DM rutin.
- Zona waktu: **Asia/Jakarta**. Validasi format jam (00:00 sampai 23:59).

### Rencana implementasi
- Pakai penjadwal tick yang sama dengan Issue 3.6. Setiap menit, cek jadwal yang hari dan jamnya cocok **dan** `last_run_date` bukan hari ini. Kolom `last_run_date` mencegah pengumuman ganda kalau tick terjadi dua kali di menit yang sama atau bot restart.
- Perhitungan "sekarang hari apa dan jam berapa di Jakarta" pakai `Intl.DateTimeFormat` dengan `timeZone: 'Asia/Jakarta'`. **Jangan** pakai jam sistem server, karena VPS biasanya memakai UTC.
- Tidak perlu library cron. Kalau ternyata kebutuhan jadwal jadi rumit, usulkan dulu ke Reza sebelum menambah dependency.

### Kriteria selesai
- [ ] Jadwal berjalan tepat waktu (WIB) di server hosting yang memakai UTC.
- [ ] Pengumuman tidak ganda setelah bot restart.

---

## Issue 7.4: Statistik mabar

### Spesifikasi
- Sumber data: tabel `invite_targets` (jawaban "gas") dan `lobby_members` dari Fase 3. Tidak perlu tabel baru.
- `/stats top [periode]` dengan periode Minggu ini, Bulan ini, atau Semua. Menampilkan papan peringkat 10 member yang paling sering ikut mabar (jumlah "Gas" + jumlah ikut lobby), dengan medali 🥇🥈🥉.
- `/stats aku`: statistik pribadi (total diajak, total gas, persentase gas, total ikut lobby).
- ❓ Apakah jawaban "Gas" dihitung sebagai "ikut"? Ini hanya pernyataan mau ikut, bukan bukti benar-benar main. Diskusikan definisinya dengan Reza.

### Rencana implementasi
- Query agregasi (`COUNT`, `GROUP BY`) ditaruh di repository baru `statsRepo.js`.
- Data lama dari Fase 3 mungkin perlu dibersihkan secara berkala. Kalau tabel dibersihkan, statistik ikut hilang. ❓ Putuskan dengan Reza: simpan semua data, atau buat tabel ringkasan terpisah sebelum data lama dihapus.

### Kriteria selesai
- [ ] Peringkat sesuai data di database (cek manual dengan query langsung).

---

## Issue 7.5: Siapa yang online (Presence)

### Spesifikasi
- Butuh intent **`GuildPresences`** (privileged). Tambahkan di `config.js` hanya saat issue ini dikerjakan.
- `/online` menampilkan member yang sedang online, idle, atau DND, dikelompokkan per status. Kalau aktivitasnya terdeteksi "Mobile Legends", beri tanda 🎮.
- **Catatan dari PRD:** status "main Mobile Legends" sering **tidak terdeteksi** kalau main dari HP. Jadi informasi ini hanya tambahan, **jangan** dijadikan syarat atau filter fitur lain.
- (Opsional) Saat `/ajak`, tampilkan di balasan siapa saja target yang sedang online.
- Tambahkan juga status online ke `/member info` (yang di Fase 2 sengaja tidak ditampilkan).

### Kriteria selesai
- [ ] `/online` menampilkan status yang benar, dan bot tetap berjalan normal.

---

## Issue 7.6: Integrasi Spotify / kalender (riset dulu)

### Tujuan
**Bukan implementasi.** Issue ini hanya menghasilkan dokumen riset singkat untuk Reza.

### Pertanyaan riset
**Spotify**
- Apa yang diinginkan: memutar link playlist Spotify lewat `/play`, atau menampilkan lagu yang sedang didengar member?
- Spotify **tidak menyediakan audio** untuk diputar bot. Biasanya library musik hanya membaca judul dari link Spotify lalu mencari lagunya di sumber lain. Cek apakah extractor discord-player yang dipakai sudah mendukung ini, dan apa syaratnya (API key Spotify? ketentuan pemakaian?).
- Menampilkan lagu yang sedang didengar member bisa dilakukan lewat Presence (Issue 7.5), tanpa API Spotify.

**Kalender**
- Kalender apa (Google Calendar)? Untuk apa: menyinkronkan jadwal mabar (Issue 7.3) ke kalender member?
- Integrasi ini butuh login OAuth per user, jadi jauh lebih rumit (perlu server web untuk callback OAuth). Bandingkan dengan alternatif sederhana: Discord **Scheduled Events** bawaan, yang bisa dibuat bot dan otomatis muncul di Discord member.

### Hasil
Dokumen singkat (1 halaman) berisi pilihan, kompleksitas, biaya, dan rekomendasi. Reza yang memutuskan lanjut atau tidak.

### Kriteria selesai
- [ ] Dokumen riset diserahkan ke Reza.
