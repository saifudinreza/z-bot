# Fase 2: Manajemen Member (F2, P0)

**Target fase:** admin bisa mengatur member (lihat info, role, nickname, timeout, kick, ban, invite) dari slash command, dengan pengaman hierarki role dan semua aksi tercatat di channel log.

**Selesai kalau:** semua command member jalan, kick/ban memakai konfirmasi tombol, dan setiap aksi muncul di `#zare-log`.

**Prasyarat:** Fase 1 selesai.

| Issue | Judul | Estimasi |
|---|---|---|
| 2.1 | Logger ke channel log | Kecil |
| 2.2 | Helper hierarki dan izin (`permissions.js`) | Sedang |
| 2.3 | Helper konfirmasi tombol | Kecil |
| 2.4 | `/member info` dan `/member list` | Sedang |
| 2.5 | `/role tambah` dan `/role hapus` | Kecil |
| 2.6 | `/nick` | Kecil |
| 2.7 | `/timeout` | Kecil |
| 2.8 | `/kick` dan `/ban` (dengan konfirmasi) | Sedang |
| 2.9 | `/unban` | Kecil |
| 2.10 | `/invite` | Kecil |

Issue 2.1 sampai 2.3 adalah fondasi, jadi kerjakan dulu. Setelah itu 2.4 sampai 2.10 boleh dikerjakan dalam urutan apa pun.

---

## Persiapan Sebelum Mulai (oleh Reza)

Langkah ini dilakukan di Discord, bukan di kode. Implementor cukup menuliskannya di README nanti.

1. Buat channel `#zare-log` (sebaiknya hanya bisa dilihat admin), salin ID-nya ke `LOG_CHANNEL_ID` di `.env`.
2. Di Server Settings → Roles, taruh role Zare **di atas** semua role yang akan diatur Zare.
3. Pastikan role Zare punya izin: Manage Roles, Manage Nicknames, Moderate Members, Kick Members, Ban Members, Create Instant Invite, View Channel dan Send Messages + Embed Links di `#zare-log`.
4. Di `config.js`, tambahkan intent `GuildMembers` (sudah dinyalakan di Developer Portal menurut PRD).

---

## Issue 2.1: Logger ke channel log

### Tujuan
Setiap aksi moderasi tercatat di channel log Discord dan di console.

### Spesifikasi
- Tambahkan fungsi `logAction` di `src/lib/logger.js` (atau `src/lib/modLog.js` kalau ingin terpisah).
- Input: client, jenis aksi, pelaku, target, alasan, dan detail tambahan opsional (misal durasi timeout, nama role).
- Output: embed di channel `LOG_CHANNEL_ID` berisi:
  - Judul sesuai aksi, misal "👢 Kick", "🔨 Ban", "⏱️ Timeout", "🏷️ Role ditambah".
  - Warna per jenis aksi: merah untuk ban, oranye untuk kick/timeout, biru untuk role/nick/invite, hijau untuk unban.
  - Field: Target (mention + ID), Oleh (mention), Alasan (atau "-"), dan detail.
  - Timestamp.
- Juga ditulis ke console lewat `logger.info`.

### Rencana implementasi
- Ambil channel lewat cache client, kalau tidak ada baru fetch.
- **Logging tidak boleh menggagalkan aksi.** Kalau `LOG_CHANNEL_ID` kosong, channel tidak ditemukan, atau Zare tidak punya izin kirim pesan: catat `logger.warn` (cukup sekali, jangan setiap aksi) lalu lanjutkan. Aksi moderasinya sendiri tetap dianggap berhasil.
- Panggil `logAction` **setelah** aksi Discord berhasil, bukan sebelum.

### Kriteria selesai
- [ ] Aksi uji muncul di `#zare-log` dengan embed yang rapi.
- [ ] Mengosongkan `LOG_CHANNEL_ID` tidak membuat command gagal.

---

## Issue 2.2: Helper hierarki dan izin (`src/lib/permissions.js`)

### Tujuan
Satu tempat untuk semua aturan "boleh atau tidak", supaya setiap command moderasi memakai aturan yang sama.

### Spesifikasi
Dua fungsi utama. Keduanya mengembalikan objek `{ ok: boolean, reason: string }`. `reason` berisi pesan Bahasa Indonesia yang siap ditampilkan ke user.

**`checkMemberAction(executor, target, action)`**, dengan `action` salah satu dari `kick`, `ban`, `timeout`, `nick`, `role`. Ditolak jika:
1. Target adalah diri sendiri → "Nggak bisa ke diri sendiri."
2. Target adalah Zare → "Aku nggak bisa ngatur diriku sendiri."
3. Target adalah **pemilik server** → "Pemilik server nggak bisa diatur."
4. Role tertinggi target **sama atau lebih tinggi** dari role tertinggi pelaku, **kecuali** pelaku adalah pemilik server → "Role dia setara atau lebih tinggi dari kamu."
5. Role tertinggi target sama atau lebih tinggi dari role tertinggi Zare → "Role dia lebih tinggi dari role Zare. Naikkan role Zare di Server Settings."
6. Flag bawaan discord.js untuk aksi itu bernilai false: `kickable`, `bannable`, `moderatable` (untuk timeout), atau `manageable` (untuk nick dan role). Flag ini sudah memperhitungkan izin dan hierarki Zare, jadi pakai sebagai pengecekan terakhir.

**`checkRoleAction(executor, role)`**, untuk tambah atau hapus role. Ditolak jika:
1. Role adalah `@everyone`.
2. Role adalah **managed role** (dibuat otomatis oleh integrasi atau bot lain, properti `managed`). Role seperti ini tidak bisa diberikan manual.
3. Posisi role sama atau lebih tinggi dari role tertinggi Zare.
4. Posisi role sama atau lebih tinggi dari role tertinggi pelaku, kecuali pelaku pemilik server.

**`hasPermission(interaction, permissionFlag)`**: pengecekan ulang izin pelaku di dalam kode, memakai `interaction.memberPermissions`.

### Rencana implementasi
- Pakai `comparePositionTo` atau `roles.highest.position` untuk membandingkan hierarki.
- Pemilik server dideteksi lewat `guild.ownerId`.
- Fungsi-fungsi ini **murni** (tidak mengirim pesan, tidak melempar error), jadi gampang dipakai dari mana saja.

**Alasan desain:** sesuai PRD, "Zare menolak mengatur member yang role-nya lebih tinggi dari role Zare atau dari role pemberi perintah". Kalau aturan ini ditulis ulang di setiap command, cepat atau lambat akan ada yang tidak konsisten.

### Kunci ganda untuk command admin
Setiap command admin dikunci di **dua lapis**, sesuai PRD:
1. **Saat registrasi:** `setDefaultMemberPermissions(...)`, supaya Discord menyembunyikan command dari member biasa.
2. **Di dalam kode:** `hasPermission(...)` di awal `execute`, karena admin server bisa mengubah izin command lewat Server Settings → Integrations.

Pemetaan izin:

| Command | Izin Discord |
|---|---|
| `/member list` | ManageGuild (dicek di kode, lihat Issue 2.4) |
| `/role` | ManageRoles |
| `/nick` | ManageNicknames |
| `/timeout` | ModerateMembers |
| `/kick` | KickMembers |
| `/ban`, `/unban` | BanMembers |
| `/invite` | CreateInstantInvite |

### Kriteria selesai
- [ ] Semua aturan di atas diimplementasikan dan dipakai oleh setiap command di fase ini.
- [ ] Tidak ada command moderasi yang membandingkan role sendiri tanpa lewat helper ini.

---

## Issue 2.3: Helper konfirmasi tombol

### Tujuan
Fungsi umum untuk meminta konfirmasi "Yakin?" sebelum aksi berat.

### Spesifikasi
- File: `src/lib/confirm.js`, fungsi `askConfirmation(interaction, message, options)`.
- Mengirim balasan **ephemeral** berisi pesan dan dua tombol: **"Ya, lanjut"** (merah, style Danger) dan **"Batal"** (abu-abu).
- Mengembalikan `true` jika "Ya" diklik, `false` jika "Batal" diklik atau waktu habis.
- Batas waktu default 30 detik. Kalau habis, edit pesan menjadi "⌛ Waktu habis, dibatalkan." dan hapus tombolnya.
- Setelah diklik, tombol dihapus atau dinonaktifkan supaya tidak bisa diklik dua kali.

### Rencana implementasi
- Pakai `awaitMessageComponent` pada pesan balasan, dengan filter: hanya user yang memberi perintah, dan `customId` yang cocok.
- `customId` tombol menyertakan ID interaksi, misal `confirm:yes:<interactionId>`, supaya unik dan tidak bentrok dengan konfirmasi lain yang sedang berjalan.
- Tangkap error timeout dari `awaitMessageComponent` dan perlakukan sebagai "batal". Itu bukan error sistem.
- Konfirmasi ini **boleh** hilang kalau bot restart. Aksinya hanya batal, tidak berbahaya.

### Kriteria selesai
- [ ] Ya, Batal, dan timeout menghasilkan perilaku yang benar.
- [ ] Orang lain tidak bisa mengklik tombol konfirmasi milik admin. Karena pesannya ephemeral, ini otomatis, tapi filter user tetap wajib dipasang.

---

## Issue 2.4: `/member info` dan `/member list`

### Spesifikasi

**`/member info [user]`**, bisa dipakai semua member.
- Opsi `user` opsional. Kalau kosong, tampilkan info diri sendiri.
- Embed berisi: avatar, username dan nickname, ID, akun dibuat (`<t:..:R>`), gabung server (`<t:..:R>`), daftar role (tanpa `@everyone`, urut dari tertinggi, kalau terlalu panjang tampilkan "dan N lainnya"), dan status timeout kalau sedang di-timeout (sampai kapan).
- Status online: **tidak ditampilkan di fase ini** karena butuh intent `GuildPresences` (P2). Jangan tampilkan field kosong.
- Kalau user yang dipilih sudah keluar dari server, tampilkan info user dasar dengan catatan "Sudah nggak ada di server".
- Balasan publik.

**`/member list [role]`**, khusus admin.
- Daftar member, bisa difilter per role.
- Embed bernomor: mention dan tanggal gabung, **15 member per halaman**.
- Tombol paginasi ◀️ ▶️, hanya bisa diklik oleh pemberi perintah, aktif selama 2 menit. Setelah itu tombol dinonaktifkan.
- Footer: "Halaman 1/3 · Total 42 member".
- Bot tidak ikut ditampilkan, kecuali kalau difilter per role yang berisi bot.
- Balasan ephemeral.

### Rencana implementasi
- Satu file `src/commands/member/member.js` dengan dua subcommand.
- **Masalah izin per subcommand:** `setDefaultMemberPermissions` berlaku untuk **seluruh** command, tidak bisa per subcommand. Karena `info` boleh untuk semua, command `/member` **tidak** diberi default permission. Pengecekan admin untuk `list` dilakukan **di kode** lewat `hasPermission(ManageGuild)`. Tulis komentar di kode yang menjelaskan alasan ini.
- `list` butuh `guild.members.fetch()` untuk mendapat semua member (cache bisa tidak lengkap). Panggil `deferReply` dulu karena fetch bisa lama. Server Reza kecil, jadi fetch semua aman.
- Logika paginasi (memotong array dan membuat tombol) dibuat sebagai helper umum di `src/lib/paginate.js`, karena akan dipakai lagi oleh `/queue` (Fase 4) dan `/squad list` (Fase 3).

### Edge case
- Role filter tidak punya member → "Nggak ada member dengan role itu."
- Hanya satu halaman → tombol paginasi tidak ditampilkan.

### Kriteria selesai
- [ ] `/member info` jalan untuk diri sendiri, orang lain, dan user yang sudah keluar.
- [ ] `/member list` ditolak untuk non-admin dengan pesan jelas.
- [ ] Paginasi jalan dan tombol mati setelah 2 menit.

---

## Issue 2.5: `/role tambah` dan `/role hapus`

### Spesifikasi
- Opsi: `member` (user, wajib), `role` (role, wajib).
- `tambah`: kalau member sudah punya role itu → "Budi udah punya role @Squad."
- `hapus`: kalau member tidak punya role itu → "Budi nggak punya role @Squad."
- Berhasil → "✅ Role @Squad ditambahkan ke @Budi." Balasan publik, tapi **jangan ping role-nya**: atur `allowedMentions` supaya role tidak ter-mention.
- Dicatat di log.

### Rencana implementasi
- Validasi pakai `checkMemberAction(executor, target, 'role')` **dan** `checkRoleAction(executor, role)`.
- Saat memanggil API, sertakan **alasan audit log**, misal `"oleh <username pelaku> via Zare"`, supaya Audit Log Discord menunjukkan siapa admin aslinya, bukan hanya "Zare".

### Kriteria selesai
- [ ] Tambah dan hapus berhasil.
- [ ] Role managed, `@everyone`, dan role di atas Zare ditolak dengan pesan yang jelas.

---

## Issue 2.6: `/nick`

### Spesifikasi
- Opsi: `member` (wajib), `nama` (string, opsional, maksimal 32 karakter, batas Discord, pakai `setMaxLength(32)`).
- `nama` kosong → **reset** nickname ke nama asli.
- Balasan: "✅ Nickname @Budi diganti jadi **Budi Jago**." atau "✅ Nickname @Budi direset."
- Dicatat di log beserta nickname lama dan baru.

### Edge case
- Pemilik server tidak bisa diganti nickname-nya oleh bot (batasan Discord). Sudah tertangani oleh helper.

### Kriteria selesai
- [ ] Ganti dan reset nickname berhasil, tercatat di log.

---

## Issue 2.7: `/timeout`

### Spesifikasi
- Opsi:
  - `member` (wajib).
  - `durasi` (wajib, **pilihan tetap**): 60 detik, 5 menit, 10 menit, 1 jam, 1 hari, 1 minggu, dan **"Lepas timeout"**.
  - `alasan` (opsional, maksimal 200 karakter).
- Berhasil → "⏱️ @Budi di-timeout 10 menit. Alasan: spam." Tampilkan juga waktu berakhirnya dengan `<t:..:R>`.
- "Lepas timeout" menghapus timeout yang sedang berjalan. Kalau member tidak sedang di-timeout → "Budi lagi nggak di-timeout."

### Rencana implementasi
- Pilihan durasi dibuat dengan `addChoices`. Nilainya dalam milidetik, dan "Lepas" bernilai 0. Ini lebih aman daripada parsing teks bebas seperti "10m" yang rawan salah ketik.
- Batas maksimal timeout dari Discord adalah **28 hari**. Pilihan di atas sudah di bawah batas itu.
- Validasi pakai `checkMemberAction(..., 'timeout')`. Discord juga menolak timeout untuk member yang punya izin Administrator, dan flag `moderatable` sudah memperhitungkannya.

### Kriteria selesai
- [ ] Timeout dan lepas timeout berhasil dan tercatat di log.
- [ ] Admin server tidak bisa di-timeout dan pesan penolakannya jelas.

---

## Issue 2.8: `/kick` dan `/ban` (dengan konfirmasi)

### Spesifikasi

**`/kick member [alasan]`**
1. Validasi pakai helper. Kalau ditolak, balas ephemeral dengan alasannya.
2. Minta konfirmasi: "Yakin mau kick **Budi**? Alasan: ...".
3. Kalau Ya: **cek ulang validasi**, karena kondisi bisa berubah selama 30 detik menunggu. Lalu (opsional) coba DM target, kemudian kick.
4. Edit pesan konfirmasi: "👢 Budi sudah di-kick." Kirim juga pengumuman singkat publik di channel (tanpa ping).
5. Catat di log.

**`/ban user [alasan] [hapus_pesan]`**
- Sama seperti kick, ditambah opsi `hapus_pesan` (pilihan: Jangan hapus, 1 jam terakhir, 24 jam terakhir, 7 hari terakhir). Opsi ini dikonversi ke parameter penghapusan pesan dalam detik. Di v14 namanya `deleteMessageSeconds`, cek dokumentasi.
- Opsi `user` bertipe user (bukan member), supaya bisa mem-ban orang yang **tidak ada di server** (pre-ban). Kalau target bukan member, lewati pengecekan hierarki dan langsung pakai `guild.bans.create`.
- Kalau user sudah di-ban → "Dia udah di-ban."

### DM ke target (opsional, disarankan)
- Sebelum kick/ban, coba kirim DM: "Kamu di-kick dari **<nama server>**. Alasan: ...".
- DM **harus dikirim sebelum** aksi, karena setelah dikeluarkan bot tidak bisa DM orang itu lagi (tidak ada server bersama).
- Kalau DM gagal (DM tertutup), **abaikan** dan lanjutkan aksi. Catat di log "DM gagal terkirim".

### Kriteria selesai
- [ ] Kick dan ban selalu lewat konfirmasi.
- [ ] Timeout dan batal tidak melakukan aksi apa pun.
- [ ] Ban bisa dilakukan ke user yang tidak ada di server.
- [ ] Alasan muncul di Audit Log Discord dan di `#zare-log`.

---

## Issue 2.9: `/unban`

### Spesifikasi
- Opsi `user_id` (string, wajib). User yang di-ban tidak ada di server, jadi tidak bisa dipilih lewat opsi user biasa.
- (Disarankan) Pakai **autocomplete** dari daftar ban, menampilkan "username (ID)" dengan maksimal 25 hasil, difilter berdasarkan teks yang diketik.
- Validasi format ID: hanya angka, 17 sampai 20 digit. Kalau salah → "Format ID salah."
- Kalau user tidak sedang di-ban → "User itu nggak lagi di-ban."
- Berhasil → "✅ <username> sudah di-unban." Catat di log.
- Tidak perlu konfirmasi, karena unban bukan aksi yang merusak.

### Kriteria selesai
- [ ] Unban berhasil, autocomplete menampilkan daftar ban, dan ID tidak valid ditolak.

---

## Issue 2.10: `/invite`

### Spesifikasi
- Opsi:
  - `durasi` (pilihan): 30 menit, 1 jam, 6 jam, 12 jam, 1 hari, 7 hari, Selamanya. Default 1 hari.
  - `max_pakai` (integer, 0 sampai 100, 0 berarti tak terbatas). Default 0.
  - `channel` (opsional, text channel). Default channel tempat command dipakai.
- Balasan ephemeral berisi link invite dan ringkasan: "Berlaku sampai <t:..:f>, maksimal 5 kali pakai."
- Selalu membuat invite **baru**, jangan memakai ulang invite lama (opsi `unique: true`).
- Dicatat di log (siapa yang membuat, durasi, batas pakai).

### Kriteria selesai
- [ ] Link invite valid, durasi dan batas pakai sesuai pilihan, dan tercatat di log.

---

## Ringkasan Struktur Akhir Fase 2

```
src/
├── commands/member/   # member.js, role.js, nick.js, timeout.js, kick.js, ban.js, unban.js, invite.js
└── lib/
    ├── logger.js      # + logAction ke channel
    ├── permissions.js # aturan hierarki dan izin
    ├── confirm.js     # tombol konfirmasi
    └── paginate.js    # helper halaman (dipakai lagi di fase berikutnya)
```

## Cara Uji Manual Fase 2

Siapkan akun kedua (akun alt atau teman) dengan role biasa.

1. Dari akun alt (non-admin): `/role`, `/kick` dan sejenisnya tidak muncul di menu. `/member list` ditolak.
2. Dari akun admin: jalankan setiap command terhadap akun alt dan cek hasilnya di Discord serta di `#zare-log`.
3. Taruh role akun alt **di atas** role Zare, lalu coba `/kick`. Harus ditolak dengan pesan "Role dia lebih tinggi dari role Zare".
4. `/kick` lalu klik **Batal**, lalu `/kick` dan biarkan 30 detik. Keduanya tidak boleh melakukan kick.
5. Cek Audit Log Discord: alasannya menyebut nama admin.

Setelah fase ini selesai: **berhenti** dan jelaskan ke Reza.
