# Issues: Rencana Pengerjaan Zare

Folder ini berisi rencana kerja Zare yang diturunkan dari [`PRD.md`](../PRD.md). Setiap file mewakili satu fase dan berisi beberapa **issue** kecil yang bisa dikerjakan satu per satu.

Issue ini ditulis untuk **junior developer atau AI model yang lebih murah**. Isinya spesifikasi dan rencana, bukan kode. Implementor menulis kodenya sendiri dengan mengikuti rencana ini.

## Daftar Fase

| Fase | File | Prioritas | Bergantung pada |
|---|---|---|---|
| 1 | ✅ Sudah dikerjakan: [issue #1](https://github.com/saifudinreza/z-bot/issues/1), [PR #2](https://github.com/saifudinreza/z-bot/pull/2) | P0 | - |
| 2 | ✅ Sudah dikerjakan: [issue #3](https://github.com/saifudinreza/z-bot/issues/3), [PR #6](https://github.com/saifudinreza/z-bot/pull/6) | P0 | Fase 1 |
| 3 | ✅ Sudah dikerjakan: [issue #4](https://github.com/saifudinreza/z-bot/issues/4), [PR #7](https://github.com/saifudinreza/z-bot/pull/7) | P0 | Fase 1, 2 (logger) |
| 4 | ✅ Sudah dikerjakan: [issue #5](https://github.com/saifudinreza/z-bot/issues/5), [PR #8](https://github.com/saifudinreza/z-bot/pull/8) (**dihapus lagi** di [PR #12](https://github.com/saifudinreza/z-bot/pull/12), pakai bot musik terpisah) | P1 | Fase 1 |
| 5 | ✅ Sudah dikerjakan: [issue #10](https://github.com/saifudinreza/z-bot/issues/10), [PR #12](https://github.com/saifudinreza/z-bot/pull/12) (issue tetap terbuka sampai bot terpasang di server) | - | Fase 1–4 |
| 6 | ❌ Dibatalkan (asisten suara bergantung pada fitur musik): [issue #9](https://github.com/saifudinreza/z-bot/issues/9), [PR #14](https://github.com/saifudinreza/z-bot/pull/14) | P2 | - |
| 7 | ✅ Sudah dikerjakan: [issue #11](https://github.com/saifudinreza/z-bot/issues/11), [PR #13](https://github.com/saifudinreza/z-bot/pull/13) (belum diuji di server) | P2 | Fase 3 |

Kerjakan **berurutan**. Jangan mulai fase berikutnya sebelum semua kriteria selesai di fase sekarang terpenuhi dan sudah diuji di server.

## Cara Membaca Satu Issue

Setiap issue memakai format yang sama:

- **Tujuan**: satu-dua kalimat tentang hasil yang diharapkan.
- **Ruang lingkup**: apa yang termasuk dan apa yang **tidak** termasuk. Jangan kerjakan yang di luar lingkup.
- **Spesifikasi**: perilaku yang harus terjadi, termasuk opsi command dan pesan ke user.
- **Rencana implementasi**: file yang dibuat atau diubah, alur logika, dan alasan desainnya.
- **Edge case**: situasi tidak normal yang wajib ditangani.
- **Kriteria selesai**: checklist. Issue baru dianggap selesai kalau semua dicentang.
- **Cara uji manual**: langkah uji di server Discord.

## Aturan Wajib untuk Implementor

Aturan ini berlaku di semua issue (diambil dari PRD bagian 12):

1. **Jangan pernah membaca, menampilkan, mencetak ke log, atau meng-commit isi `.env`.** Kalau butuh contoh, pakai `.env.example` yang isinya kosong.
2. **Sebelum menambah dependency baru**, tulis dulu nama paket, fungsinya, dan alasannya, lalu tunggu persetujuan Reza. Dependency yang sudah disebut di issue dianggap sudah disetujui *secara rencana*, tapi tetap sebutkan saat menginstal.
3. **Jelaskan setiap file baru** dalam Bahasa Indonesia: fungsinya dan alasan desainnya, singkat saja.
4. Setelah satu fase selesai, **berhenti** dan tulis ringkasan apa yang dibuat. Jangan lanjut sendiri.
5. Kalau menemukan sesuatu di issue yang salah atau tidak mungkin dikerjakan (misalnya API library sudah berubah), **berhenti dan laporkan**. Jangan menebak atau mengarang solusi lain diam-diam.
6. Selalu cek dokumentasi versi library yang benar-benar terpasang (`node_modules/<paket>/` atau situs resminya). Jangan mengandalkan ingatan, karena API discord.js dan discord-player sering berubah antar versi.

## Konvensi Bersama

Konvensi ini ditetapkan di Fase 1 dan dipakai terus sampai akhir.

### Bahasa dan nada
- Semua teks yang dilihat user memakai **Bahasa Indonesia santai** ("Gas", "Siap", "Waduh, ada yang error nih").
- Nama command dan opsi slash command memakai Bahasa Indonesia sesuai PRD (`/ajak`, `teman`, `alasan`). Huruf kecil semua, tanpa spasi (aturan Discord).
- Nama variabel, fungsi, dan file kode memakai **Bahasa Inggris** dalam camelCase, supaya konsisten dengan library.

### Kontrak file command
Setiap file di `src/commands/<kategori>/<nama>.js` wajib mengekspor:
- `data`: definisi slash command (dibuat dengan `SlashCommandBuilder`).
- `execute(interaction)`: fungsi async yang menjalankan command.
- (opsional) `autocomplete(interaction)`: kalau command punya opsi autocomplete.

Nama kategori diambil dari nama folder dan dipakai oleh `/help`.

### Kontrak file event
Setiap file di `src/events/<namaEvent>.js` mengekspor `name` (nama event discord.js), `once` (boolean), dan `execute(...args)`.

### Command tipis, logika di service
File command hanya bertugas **membaca input, memanggil fungsi logika, lalu membalas**. Logika bisnis (kirim ajakan, cek hierarki role) ditaruh di `src/lib/` atau `src/services/`. Alasannya:
- Logika yang sama bisa dipanggil dari tombol, command lain, dan nanti **perintah suara (Fase 6)**.
- Lebih gampang dibaca dan diuji.

### Konvensi `customId` tombol
Format: `<fitur>:<aksi>:<data1>:<data2>...`. Contoh: `ajak:jawab:42:gas`, `lobby:ikut:7`.
- Maksimal 100 karakter (batas Discord).
- Tombol yang harus tetap berfungsi setelah bot restart (DM ajakan, lobby) **wajib** menyimpan ID data di `customId` dan datanya di database. Jangan mengandalkan variabel di memori.
- Tombol konfirmasi yang hanya hidup sebentar (kick/ban, paginasi) boleh memakai collector dengan batas waktu.

### Balasan ephemeral
- Pesan yang hanya relevan untuk pemberi perintah (error, konfirmasi, daftar pribadi) dikirim **ephemeral** (cuma terlihat oleh dia).
- Di discord.js v14 versi baru, opsi `ephemeral: true` sudah deprecated. Pakai `flags: MessageFlags.Ephemeral`. Cek dokumentasi versi yang terpasang.

### Penanganan error
- Tidak ada command yang boleh membuat bot crash.
- Error ditangkap di satu tempat (handler `interactionCreate`), lalu user mendapat pesan ramah dan detailnya masuk ke log.
- Error yang **sudah diperkirakan** (target tidak ditemukan, izin kurang) tidak dianggap error sistem. Balas saja dengan pesan yang jelas, tanpa stack trace di log.

### Waktu
- Zona waktu acuan: **Asia/Jakarta (WIB)**.
- Untuk menampilkan waktu di Discord, pakai format timestamp Discord (`<t:UNIX:R>` / `<t:UNIX:f>`) supaya otomatis menyesuaikan zona waktu tiap pembaca.

## Definition of Done (berlaku untuk semua issue)

- [ ] Semua kriteria selesai di issue terpenuhi.
- [ ] Sudah diuji manual di server Discord sesuai bagian "Cara uji manual".
- [ ] Tidak ada `console.log` sisa debug. Logging pakai `logger`.
- [ ] Tidak ada token, ID rahasia, atau isi `.env` di kode.
- [ ] Setiap file baru sudah dijelaskan singkat dalam Bahasa Indonesia.
- [ ] Kalau ada dependency baru, sudah disebutkan dan disetujui.
