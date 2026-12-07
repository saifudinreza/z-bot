# Fase 4: Musik (F4, P1)

**Target fase:** Zare bisa memutar musik di voice channel dengan antrean dan kontrol lengkap, serta keluar sendiri saat voice kosong.

**Selesai kalau:** `/play` jalan, antrean dan skip berfungsi, dan Zare keluar otomatis setelah voice kosong 3 menit.

**Prasyarat:** Fase 1 selesai. Helper paginasi dari Fase 2 dipakai untuk `/queue`.

| Issue | Judul | Estimasi |
|---|---|---|
| 4.0 | Spike: verifikasi library musik dan voice | Sedang (time-box 2 jam) |
| 4.1 | Setup player dan extractor | Sedang |
| 4.2 | Guard voice channel | Kecil |
| 4.3 | Service musik (`musicService`) | Sedang |
| 4.4 | `/play` | Sedang |
| 4.5 | Kontrol: `/skip`, `/pause`, `/resume`, `/stop`, `/leave` | Kecil |
| 4.6 | `/queue` dan `/nowplaying` | Sedang |
| 4.7 | `/volume` dan `/loop` | Kecil |
| 4.8 | Pesan "Now playing" dengan tombol | Sedang |
| 4.9 | Auto-leave dan penanganan error player | Kecil |

---

## Keputusan Desain Penting (baca dulu)

1. **Library:** `discord-player` + `@discord-player/extractor`, di atas `@discordjs/voice`, sesuai PRD. Library ini sudah menyediakan antrean, pencarian, loop, dan volume, jadi kita tidak perlu membuatnya sendiri.
2. **Sumber musik:** mulai dari **SoundCloud** (stabil). **YouTube tidak dipasang** di fase ini. YouTube sering berubah dan memblokir bot, jadi hanya opsional (lihat Issue 4.1).
3. **Semua logika musik ditaruh di `src/services/musicService.js`.** Slash command, tombol "Now playing", dan perintah suara (Fase 6) memanggil fungsi yang sama, misal `skip(guildId)` atau `play(member, query)`. Ini **wajib**, karena Fase 6 bergantung padanya.
4. **Satu player untuk seluruh bot**, dibuat sekali saat start. Jangan membuat player baru di setiap command.

---

## Issue 4.0: Spike — verifikasi library musik dan voice

### Tujuan
Memastikan versi library yang akan dipakai **benar-benar bisa** memutar audio di voice Discord saat ini, sebelum membangun fitur di atasnya.

### Latar belakang
- Library musik Discord sering berubah API-nya antar versi besar (discord-player v6 ke v7, dst.). Contoh kode dari internet banyak yang sudah usang.
- Discord menerapkan **enkripsi end-to-end untuk voice (protokol DAVE)**. Bot harus memakai versi `@discordjs/voice` yang mendukung DAVE. Biasanya ini butuh paket pendukung tambahan, misal `@snazzah/davey`. Tanpa itu bot bisa gagal terhubung atau tidak bersuara.

### Yang dilakukan
1. Baca dokumentasi resmi **discord-player versi terbaru**: panduan instalasi, daftar dependency wajib (opus encoder, FFmpeg, dukungan DAVE), dan versi `@discordjs/voice` yang kompatibel.
2. Tulis daftar dependency yang dibutuhkan beserta alasannya, lalu **minta persetujuan Reza**. Perkiraan daftarnya:
   - `discord-player` dan `@discord-player/extractor`: player dan sumber musik.
   - `@discordjs/voice`: koneksi voice (biasanya peer dependency).
   - Opus encoder: `@discordjs/opus` (native, lebih cepat, kadang sulit dipasang di Windows) **atau** `opusscript` (JavaScript murni, lebih lambat, gampang dipasang). Untuk awal, pilih yang berhasil dipasang di laptop Reza.
   - FFmpeg: dipasang di sistem **atau** lewat paket seperti `ffmpeg-static`. Ikuti rekomendasi dokumentasi discord-player.
   - Paket DAVE, kalau disyaratkan oleh `@discordjs/voice`.
3. Buat **prototipe paling kecil** di branch atau file terpisah: satu command yang join voice dan memutar satu lagu SoundCloud.
4. Jalankan `npx discord-player` atau utilitas diagnostik dependency yang disediakan library (kalau ada) untuk mengecek kelengkapan dependency.

### Hasil yang diharapkan
Laporan singkat ke Reza:
- Versi setiap paket yang dipakai.
- Prototipe berhasil bersuara atau tidak.
- Kalau gagal: error lengkap dan dugaan penyebabnya. **Jangan lanjut ke Issue 4.1** sebelum spike berhasil.

Setelah spike selesai, **hapus prototipe**. Kode produksi ditulis ulang dengan rapi di issue berikutnya.

### Kriteria selesai
- [ ] Zare bisa join voice dan memutar satu lagu SoundCloud dengan suara terdengar.
- [ ] Daftar dependency dan versinya disetujui Reza.

---

## Issue 4.1: Setup player dan extractor

### Spesifikasi
- File: `src/music/player.js`, berisi fungsi `setupPlayer(client)` yang dipanggil satu kali di `index.js` setelah client dibuat.
- Membuat instance `Player` dan memuat extractor **SoundCloud** (plus extractor lain yang aman, seperti attachment atau link file langsung, kalau tersedia). **Jangan** memuat semua extractor default sekaligus, karena sebagian bisa menyertakan sumber yang tidak diinginkan.
- Tambahkan intent `GuildVoiceStates` di `config.js`.
- Mendaftarkan listener event player (detail di Issue 4.8 dan 4.9).

### Rencana implementasi
- Cara mengakses player dan antrean dari file lain berbeda antar versi. Misalnya ada helper `useMainPlayer()` dan `useQueue()`, atau akses langsung lewat `player.nodes`. **Ikuti dokumentasi versi yang terpasang.**
- (Opsional, nanti) YouTube: kalau Reza ingin mencobanya, buat issue terpisah. Extractor YouTube biasanya paket pihak ketiga dan sering rusak. Jangan masukkan ke fase ini.

### Kriteria selesai
- [ ] Bot start tanpa error dan log "Player musik siap (extractor: SoundCloud)".

---

## Issue 4.2: Guard voice channel

### Tujuan
Satu helper untuk semua pengecekan voice sebelum command musik dijalankan.

### Spesifikasi
File `src/music/guards.js`, berisi fungsi yang mengembalikan `{ ok, reason }` (pola yang sama seperti `permissions.js`):

| Pengecekan | Pesan jika gagal |
|---|---|
| User ada di voice channel | "Masuk voice channel dulu ya." |
| Zare punya izin **Connect** dan **Speak** di channel itu | "Aku nggak punya izin masuk atau ngomong di channel itu." |
| Channel tidak penuh (batas user), kecuali Zare punya izin bypass | "Voice channel-nya penuh." |
| Kalau Zare sudah di voice lain di server ini: user harus di channel yang **sama** | "Aku lagi dipakai di **#voice-lain**. Gabung ke sana dulu." |
| Untuk command kontrol (skip, pause, dll.): ada antrean aktif | "Nggak ada lagu yang lagi diputar." |

Dua varian guard:
- `canJoin(member)` untuk `/play`.
- `canControl(member)` untuk kontrol: user harus satu channel dengan Zare dan ada antrean aktif.

**Alasan desain:** mencegah orang yang tidak ada di voice mengganggu musik orang lain, misalnya men-skip lagu dari luar channel.

### Kriteria selesai
- [ ] Semua command musik dan tombol musik memakai guard ini.

---

## Issue 4.3: Service musik (`src/services/musicService.js`)

### Spesifikasi
Fungsi yang **tidak bergantung pada objek interaksi**. Inputnya data sederhana (guild, member, query), outputnya objek hasil (bukan pesan Discord):

- `play({ member, textChannel, query })` → `{ track, queued: boolean, position }`
- `skip(guildId)` → lagu yang dilewati
- `pause(guildId)`, `resume(guildId)`
- `stop(guildId)` → kosongkan antrean dan keluar voice
- `leave(guildId)`
- `getQueue(guildId)` → lagu sekarang dan daftar antrean
- `setVolume(guildId, value)`
- `setLoop(guildId, mode)` dengan mode `off`, `track`, atau `queue`

Fungsi melempar **error dengan pesan ramah** (misal kelas `UserError`) untuk kondisi yang sudah diperkirakan, seperti "Lagu nggak ketemu". Command cukup menampilkan pesannya.

**Alasan desain:** Fase 6 (suara) memanggil `musicService.skip(guildId)` tanpa slash command. Kalau logikanya menempel di file command, Fase 6 terpaksa menduplikasi kode.

### Kriteria selesai
- [ ] Tidak ada file command atau tombol musik yang memanggil API discord-player secara langsung. Semuanya lewat service.

---

## Issue 4.4: `/play`

### Spesifikasi
- Opsi `lagu` (string, wajib, maksimal 200 karakter): judul **atau** link SoundCloud.
- Alur:
  1. Guard `canJoin`.
  2. `deferReply()`, karena pencarian bisa lebih dari 3 detik.
  3. `musicService.play(...)`.
  4. Kalau antrean kosong sebelumnya: "▶️ Memutar **Judul** - Artis". Detail lengkap muncul di pesan "Now playing" (Issue 4.8).
  5. Kalau sudah ada lagu yang diputar: "➕ **Judul** masuk antrean, posisi #3."
  6. Tidak ketemu: "Lagu **xyz** nggak ketemu. Coba judul lain atau link SoundCloud."
- Link playlist SoundCloud: semua lagu masuk antrean → "➕ 12 lagu dari playlist **Nama** masuk antrean." Batasi maksimal **100 lagu** per playlist.
- Batas antrean total: **200 lagu**.
- Opsi pemutaran:
  - Metadata antrean menyimpan text channel asal, supaya pesan "Now playing" dikirim ke sana.
  - Volume awal **50**.
  - `selfDeaf: true`, supaya Zare tidak menerima audio yang tidak perlu. **Catatan:** Fase 6 nanti butuh mendengar, jadi pengaturan ini harus bisa diubah. Taruh di satu konstanta.
- (Opsional) Autocomplete hasil pencarian untuk opsi `lagu`. Kalau dikerjakan, batasi dengan debounce atau cache singkat supaya tidak membebani pencarian. Boleh ditunda.

### Kriteria selesai
- [ ] Putar dari judul, putar dari link, dan menambah antrean berjalan.
- [ ] Lagu yang tidak ada menghasilkan pesan ramah, bukan error.

---

## Issue 4.5: Kontrol — `/skip`, `/pause`, `/resume`, `/stop`, `/leave`

### Spesifikasi
| Command | Perilaku | Balasan |
|---|---|---|
| `/skip` | Lewati lagu sekarang | "⏭️ Skip **Judul**." |
| `/pause` | Jeda. Kalau sudah dijeda → beri tahu | "⏸️ Dijeda." |
| `/resume` | Lanjut. Kalau tidak sedang dijeda → beri tahu | "▶️ Lanjut." |
| `/stop` | Kosongkan antrean dan keluar voice | "⏹️ Musik dihentikan, antrean dikosongkan." |
| `/leave` | Keluar voice (antrean ikut hilang) | "👋 Dadah." |

- Semua memakai guard `canControl`, kecuali `/leave` yang cukup mengecek bahwa Zare memang ada di voice.
- Satu file per command, sesuai PRD ("satu command satu file").
- Balasan publik, supaya orang lain di voice tahu siapa yang mengontrol musik.

### Kriteria selesai
- [ ] Semua command jalan, dan ditolak untuk user yang tidak satu voice dengan Zare.

---

## Issue 4.6: `/queue` dan `/nowplaying`

### Spesifikasi

**`/queue`**
- Embed berisi lagu yang sedang diputar dan daftar antrean bernomor ("1. Judul - Artis `3:45`"), **10 per halaman**, memakai helper paginasi dari Fase 2.
- Footer: total lagu, total durasi, dan mode loop.
- Antrean kosong → "Antrean kosong. Tambah pakai `/play`."
- Bisa dilihat siapa saja, tidak perlu satu voice. Balasan ephemeral.

**`/nowplaying`**
- Embed berisi judul (link ke sumber), artis, thumbnail, siapa yang request, **progress bar**, volume, dan mode loop.
- Progress bar memakai fitur bawaan library kalau tersedia (misal pembuat progress bar di node antrean). Kalau tidak, buat bar teks sederhana.

### Kriteria selesai
- [ ] Paginasi antrean jalan dan progress bar akurat.

---

## Issue 4.7: `/volume` dan `/loop`

### Spesifikasi
- `/volume nilai`: integer **0 sampai 100**, divalidasi lewat `setMinValue` dan `setMaxValue`. Tanpa opsi, tampilkan volume saat ini. Balasan: "🔊 Volume: 70%".
- `/loop mode`: pilihan **Off**, **Lagu**, **Antrean**. Dipetakan ke mode repeat milik library. Balasan: "🔁 Loop: Antrean".
- Keduanya memakai guard `canControl`.

### Kriteria selesai
- [ ] Volume berubah terdengar, dan ketiga mode loop berperilaku benar.

---

## Issue 4.8: Pesan "Now playing" dengan tombol

### Spesifikasi
- Setiap kali lagu mulai diputar (event "player start" dari library), Zare mengirim embed "Now playing" ke text channel yang tersimpan di metadata antrean.
- Tombol: **⏯️ Pause/Resume**, **⏭️ Skip**, **⏹️ Stop**, dengan `customId` `musik:toggle`, `musik:skip`, `musik:stop`.
- **Anti-spam:** saat lagu baru mulai, **hapus atau nonaktifkan** tombol pada pesan "Now playing" sebelumnya. Simpan ID pesan terakhir per server di memori. Ini aman hilang saat restart, karena antrean musik juga ikut hilang.
- Handler tombol: `src/buttons/musik.js`. Memakai guard `canControl` dan memanggil `musicService`. Kalau ditolak, balas ephemeral dengan alasannya.
- Setelah tombol diklik, balas singkat secara ephemeral ("⏭️ Di-skip") atau update embed.

### Kriteria selesai
- [ ] Hanya pesan "Now playing" terbaru yang punya tombol aktif.
- [ ] Orang di luar voice tidak bisa memakai tombol.

---

## Issue 4.9: Auto-leave dan penanganan error player

### Spesifikasi
- **Voice kosong** (hanya Zare tersisa) selama **3 menit** → Zare keluar dan mengirim pesan "Voice kosong, aku cabut dulu 👋". Kalau ada orang masuk lagi sebelum 3 menit, timer batal.
- **Antrean habis** → tunggu **3 menit**, lalu keluar kalau tidak ada lagu baru.
- **Zare di-kick paksa dari voice** (diputus manual oleh admin) → bersihkan antrean tanpa error.
- **Error saat memutar satu lagu** (stream gagal) → kirim "Lagu **X** gagal diputar, lanjut ke berikutnya", catat `logger.error`, lalu lanjut. Jangan crash.
- **Error umum player** → catat ke log.

### Rencana implementasi
- Pakai opsi bawaan library untuk perilaku ini, misalnya `leaveOnEmpty` + `leaveOnEmptyCooldown` = 180000 ms, dan `leaveOnEnd` + cooldown. Jangan membuat timer sendiri kalau library sudah menyediakannya.
- Karena itu, event `voiceStateUpdate` di struktur PRD **tidak perlu dibuat** di fase ini. Catat keputusan ini di ringkasan fase.
- Dengarkan event error dan player error dari library.

### Kriteria selesai
- [ ] Keluar voice setelah 3 menit kosong. Masuk lagi sebelum 3 menit membatalkan keluarnya.
- [ ] Lagu yang rusak dilewati tanpa membuat bot mati.

---

## Ringkasan Struktur Akhir Fase 4

```
src/
├── commands/music/   # play, skip, pause, resume, stop, leave, queue, nowplaying, volume, loop
├── buttons/musik.js
├── music/
│   ├── player.js     # setup player + event
│   ├── guards.js     # cek voice
│   └── ui.js         # pembuat embed dan tombol (now playing, queue)
└── services/musicService.js
```

## Cara Uji Manual Fase 4

1. Masuk voice, jalankan `/play lagu:<judul lagu populer>` → Zare masuk voice dan lagu terdengar.
2. `/play` dua lagu lagi → keduanya masuk antrean. `/queue` menampilkan 2 lagu.
3. `/skip`, `/pause`, `/resume`, `/volume 20`, `/loop Lagu` → semuanya berperilaku benar.
4. Dari akun lain **di luar** voice, klik tombol Skip → ditolak.
5. `/play` dengan judul acak seperti "asdkjhqwe" → pesan "nggak ketemu".
6. Keluar dari voice dan tunggu 3 menit → Zare keluar sendiri.
7. Putuskan Zare dari voice secara manual (klik kanan → Disconnect) → bot tidak error. `/play` lagi tetap jalan.

Setelah fase ini selesai: **berhenti** dan jelaskan ke Reza.
