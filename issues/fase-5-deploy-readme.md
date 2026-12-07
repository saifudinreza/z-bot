# Fase 5: Deploy 24 Jam + README

**Target fase:** Zare online terus tanpa laptop Reza menyala, datanya aman, dan project siap dipamerkan sebagai portofolio.

**Selesai kalau:** bot online 24 jam di server hosting, restart otomatis saat crash, database ter-backup, dan README lengkap.

**Prasyarat:** Fase 1 sampai 4 selesai.

| Issue | Judul | Estimasi |
|---|---|---|
| 5.1 | Graceful shutdown | Kecil |
| 5.2 | Pilih hosting (keputusan Reza) | Kecil |
| 5.3 | Siapkan deployment | Sedang |
| 5.4 | Backup database | Kecil |
| 5.5 | README | Sedang |
| 5.6 | Git dan GitHub | Kecil |

Issue 5.1, 5.5, dan 5.6 bisa dikerjakan sebelum hosting dipilih.

---

## Issue 5.1: Graceful shutdown

### Tujuan
Saat bot dimatikan (deploy ulang, restart server, Ctrl+C), semuanya ditutup dengan rapi tanpa merusak data.

### Spesifikasi
Saat menerima sinyal **SIGINT** (Ctrl+C) atau **SIGTERM** (dikirim hosting saat restart atau deploy):
1. Log "Zare dimatikan...".
2. Hentikan penjadwal pengingat (Issue 3.6).
3. Hentikan semua antrean musik dan keluar dari voice.
4. `client.destroy()`.
5. Tutup database (`db.close()`). WAL akan di-checkpoint dan data aman.
6. Keluar dengan exit code 0.

Pengaman:
- Kalau proses shutdown belum selesai dalam **10 detik**, paksa keluar dengan exit code 1, supaya bot tidak menggantung.
- Fungsi shutdown dijaga supaya tidak berjalan dua kali kalau sinyal datang berulang.

### Rencana implementasi
- Taruh di `src/lib/shutdown.js`. Fungsi yang perlu dibersihkan didaftarkan dari modul masing-masing, supaya `shutdown.js` tidak perlu tahu detail setiap fitur.
- Di Windows, SIGTERM tidak selalu dikirim. SIGINT (Ctrl+C) tetap bisa dipakai untuk menguji di laptop.

### Kriteria selesai
- [ ] Ctrl+C saat musik diputar membuat bot keluar voice dan proses berhenti dalam beberapa detik.
- [ ] Setelah dimatikan, tidak ada file `-wal` yang tertinggal dengan data belum tersimpan (database terbuka normal saat start berikutnya).

---

## Issue 5.2: Pilih hosting (keputusan Reza)

### Tujuan
Menentukan tempat Zare berjalan 24 jam. Implementor **tidak** memutuskan sendiri: siapkan perbandingannya, lalu Reza yang memilih.

### Kebutuhan teknis Zare
| Kebutuhan | Alasan |
|---|---|
| **Proses jalan terus** (worker atau VPS), bukan serverless atau web yang tidur | Bot Discord harus terus terhubung ke Gateway |
| **Disk persisten** | File SQLite tidak boleh hilang saat deploy atau restart |
| **FFmpeg tersedia** | Untuk musik |
| **Koneksi UDP keluar** | Voice Discord memakai UDP |
| RAM sekitar 512 MB atau lebih | Musik dan FFmpeg butuh memori lebih dari bot biasa |
| Tidak "tidur" saat idle | Hosting gratis yang tidur membuat bot offline |

### Opsi (dari PRD)
| Opsi | Kelebihan | Kekurangan |
|---|---|---|
| **VPS** (penyedia VPS kecil mana pun) | Kontrol penuh, disk persisten, FFmpeg bebas dipasang, biaya tetap | Harus mengurus server sendiri (update, keamanan). Bagus untuk belajar. |
| **Railway** | Deploy dari GitHub, gampang | Disk persisten butuh *volume*. Biaya berbasis pemakaian. |
| **Render Background Worker** | Deploy dari GitHub, gampang | Disk persisten hanya di paket berbayar. Paket gratis tidak cocok. |

**Rekomendasi:** **VPS kecil** dengan Linux (Ubuntu LTS). Alasannya: SQLite dan musik paling aman dengan disk persisten dan FFmpeg yang bisa dipasang bebas, dan mengurus VPS adalah skill yang berguna untuk calon fullstack developer.

Cek harga dan ketentuan terbaru di situs masing-masing penyedia. **Jangan mengandalkan harga dari ingatan.**

### Kriteria selesai
- [ ] Reza sudah memilih hosting, dan keputusannya dicatat di README (bagian Deploy).

---

## Issue 5.3: Siapkan deployment

Isi issue ini tergantung pilihan di 5.2. Di bawah ini dua jalur.

### Jalur A: VPS
1. **Keamanan dasar server:** login dengan SSH key (bukan password), buat user non-root untuk menjalankan bot, aktifkan firewall (hanya buka port SSH), dan nyalakan update keamanan otomatis.
2. Pasang Node.js 22 LTS (lewat NodeSource atau nvm), FFmpeg, dan build tools (untuk `better-sqlite3`, kalau prebuilt tidak tersedia).
3. Clone repo dari GitHub, lalu `npm ci --omit=dev`.
4. Buat `.env` **langsung di server** (`nano .env`), dengan izin file `600` (hanya bisa dibaca pemiliknya). **Jangan** menyalin `.env` lewat chat atau commit.
5. Jalankan bot sebagai service yang **otomatis restart dan menyala saat server boot**. Pilih salah satu:
   - **systemd** (bawaan Linux, tidak perlu dependency tambahan). Disarankan.
   - **pm2** (dependency global, ada fitur monitoring). Kalau dipilih, aktifkan juga rotasi log.
6. Log: dengan systemd, log otomatis masuk journald (`journalctl -u zare`). Pastikan ada batas ukuran.
7. Tulis langkah **update bot** di README: `git pull` → `npm ci --omit=dev` → `npm run deploy` (hanya kalau definisi command berubah) → restart service.

### Jalur B: Railway atau Render (container)
1. Buat **Dockerfile**:
   - Base image Node 22 versi slim.
   - Pasang FFmpeg dan build tools di image.
   - `npm ci --omit=dev`.
   - Jalankan sebagai user non-root.
   - Perintah start: `node src/index.js`.
   - Tambahkan `.dockerignore` (`node_modules`, `.env`, `data/`, `.git`).
2. Pasang **volume/disk persisten** ke folder `data/`. **Wajib.** Tanpa volume, semua squad dan setting hilang setiap deploy.
3. Isi environment variable lewat dashboard hosting, bukan file.
4. Pastikan jenis service-nya **worker/background**, bukan web service. Bot tidak membuka port HTTP.

### Untuk kedua jalur
- Set `NODE_ENV=production` supaya log debug tidak tampil.
- `npm run deploy` (daftar slash command) **tidak** dijalankan otomatis setiap start (lihat alasan di Issue 1.5).
- (Opsional) Command `/status` khusus admin: uptime, pemakaian memori, versi bot, dan jumlah antrean musik aktif. Berguna untuk mengecek kesehatan bot dari HP.

### Kriteria selesai
- [ ] Laptop Reza dimatikan, Zare tetap online.
- [ ] Proses bot dimatikan paksa (kill) → hidup lagi sendiri dalam kurang dari 1 menit.
- [ ] Server atau container di-restart → bot hidup lagi dan data squad masih ada.
- [ ] Musik jalan di hosting (FFmpeg dan voice berfungsi).

---

## Issue 5.4: Backup database

### Spesifikasi
- Backup `zare.db` **sekali sehari** ke folder `data/backups/` dengan nama berisi tanggal, misal `zare-2026-12-07.db`.
- Simpan **7 backup terakhir**, hapus yang lebih lama.
- Pakai **API backup bawaan `better-sqlite3`** (`db.backup(...)`), **bukan** menyalin file biasa. Menyalin file saat database sedang dipakai bisa menghasilkan salinan rusak.
- Jadwalkan di dalam bot dengan pola penjadwal yang sama seperti Issue 3.6 (cek tiap jam apakah backup hari ini sudah ada), atau lewat cron/systemd timer di VPS.
- (Opsional) Kirim salinan backup ke tempat lain (penyimpanan cloud), karena backup di disk yang sama tidak menolong kalau disk-nya rusak. Bisa jadi issue terpisah nanti.

### Kriteria selesai
- [ ] File backup harian muncul, hanya 7 yang tersimpan, dan file backup bisa dibuka dengan SQLite (tidak rusak).

---

## Issue 5.5: README

### Tujuan
README yang membuat orang lain (atau Reza 6 bulan lagi) bisa memahami dan menjalankan Zare dari nol. Juga jadi wajah portofolio.

### Isi wajib (Bahasa Indonesia)
1. **Judul + deskripsi singkat** ("Zare, bot asisten server Discord untuk mabar Mobile Legends").
2. **Fitur**: daftar per kategori dengan contoh command. Screenshot atau GIF sangat disarankan.
3. **Tech stack**: Node.js, discord.js, SQLite, discord-player, beserta alasan singkat pemilihannya.
4. **Prasyarat**: Node 22+, FFmpeg, akun Discord Developer.
5. **Setup bot di Discord Developer Portal**, langkah demi langkah:
   - Buat aplikasi dan bot, ambil token.
   - Nyalakan privileged intents yang dipakai (Server Members, dan Presence kalau nanti dipakai).
   - URL undangan bot: scope `bot` + `applications.commands`, beserta daftar izin yang dibutuhkan (lihat Fase 2).
   - Taruh role Zare di atas role member.
6. **Instalasi lokal**: clone → `npm install` → salin `.env.example` ke `.env` dan isi → `npm run deploy` → `npm start`.
7. **Penjelasan variabel `.env`**: setiap variabel, cara mendapatkannya (aktifkan Developer Mode, lalu klik kanan → Copy ID), dan mana yang wajib.
8. **Struktur folder** beserta penjelasan singkat setiap folder.
9. **Arsitektur singkat**: alur `interactionCreate` → command → service → repository → database. Diagram teks sederhana sudah cukup.
10. **Deploy**: langkah dari Issue 5.3 sesuai hosting yang dipilih, termasuk cara update.
11. **Troubleshooting**: command tidak muncul (jalankan `npm run deploy`), "Missing Permissions" (posisi role Zare), musik tidak bersuara (FFmpeg/opus/DAVE), DM tidak terkirim (privasi DM user).
12. **Lisensi** (tanyakan Reza; MIT umum untuk portofolio) dan **kredit**.

### Kriteria selesai
- [ ] Orang lain bisa menjalankan bot hanya dengan mengikuti README. Uji dengan membaca ulang dari sudut pandang orang baru.
- [ ] Tidak ada token, ID rahasia, atau info pribadi di README.

---

## Issue 5.6: Git dan GitHub

### Spesifikasi
- **Tanya Reza dulu** sebelum `git init`, membuat repo, atau push. Ini aksi yang terlihat publik.
- Sebelum commit pertama, **pastikan** `.env`, `data/`, dan `node_modules/` tidak ikut. Cek daftar file yang akan di-commit.
- Kalau ternyata token pernah ter-commit di riwayat mana pun, **langsung Reset Token** di Developer Portal. Menghapus file dari commit berikutnya tidak cukup.
- Pesan commit jelas dan dalam bentuk perintah, misal "Tambah command /ping dan /help".
- (Opsional) Aktifkan fitur secret scanning di GitHub.

### Kriteria selesai
- [ ] Repo di GitHub berisi kode tanpa rahasia, dengan README tampil di halaman depan.

---

## Cara Uji Manual Fase 5

1. Matikan laptop, lalu pakai Zare dari HP selama sehari: `/ping`, `/ajak`, dan `/play` jalan.
2. Restart server atau container dari dashboard → bot kembali online. `/squad list` masih menampilkan squad lama.
3. Cek folder backup keesokan harinya.

Setelah fase ini selesai: **berhenti** dan jelaskan ke Reza.
