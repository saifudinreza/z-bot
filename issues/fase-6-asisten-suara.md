# Fase 6: Asisten Suara (F5, P2)

**Target fase:** di voice channel, member bisa bilang "Zare, skip" atau "Zare, putar lagu X", dan Zare menjalankannya.

**Selesai kalau:** "Zare, skip" berfungsi saat mode dengar aktif, semua orang di channel tahu Zare sedang mendengarkan, dan rekaman suara tidak disimpan.

**Prasyarat:** Fase 4 (terutama `musicService`) dan Fase 5 selesai.

| Issue | Judul | Estimasi |
|---|---|---|
| 6.0 | Spike: bisakah Zare mendengar? | Sedang (time-box 1 hari) |
| 6.1 | `/dengar on` / `/dengar off` | Sedang |
| 6.2 | Penerima audio dan pemotongan ucapan | Besar |
| 6.3 | Speech-to-text | Sedang |
| 6.4 | Deteksi kata panggilan dan parser perintah | Sedang |
| 6.5 | Eksekusi perintah dan umpan balik | Sedang |
| 6.6 | Privasi, biaya, dan batasan | Kecil |

---

## ⚠️ Peringatan Risiko (baca dulu)

Ini fitur **paling berisiko** di seluruh PRD:
- **Menerima audio dari voice channel tidak didukung resmi oleh Discord** untuk bot. `@discordjs/voice` menyediakannya, tapi bisa rusak sewaktu-waktu.
- Voice Discord sekarang memakai **enkripsi end-to-end (DAVE)**. Bot harus bisa mendekripsi audio sebagai peserta panggilan, dan dukungan library untuk *menerima* audio di bawah DAVE perlu dibuktikan dulu.
- Speech-to-text berbayar per menit audio.

Karena itu fase ini **diawali spike**. Kalau spike gagal, fase ini **ditunda**, bukan dipaksakan.

---

## Issue 6.0: Spike — bisakah Zare mendengar?

### Tujuan
Membuktikan dengan prototipe kecil bahwa Zare bisa (1) menerima audio dari satu user di voice channel, (2) mengubahnya ke format yang bisa dikirim ke layanan STT, dan (3) mendapat transkrip Bahasa Indonesia yang masuk akal.

### Yang dilakukan
1. Baca dokumentasi `@discordjs/voice` versi terpasang, bagian **receiver** (penerima audio) dan catatan terkait DAVE.
2. Prototipe di file terpisah:
   - Join voice dengan **`selfDeaf: false`**. Bot yang deaf tidak menerima audio.
   - Dengarkan event "user mulai bicara" dari receiver, lalu subscribe ke audio user itu dengan perilaku "berhenti setelah hening sekitar 1 detik".
   - Audio yang diterima berupa paket **Opus**. Decode ke **PCM** (48 kHz stereo), lalu ubah ke format yang diminta STT (biasanya 16 kHz mono, WAV atau PCM mentah). Decoder Opus biasanya lewat `prism-media` (sudah menjadi dependency `@discordjs/voice`) atau opus encoder yang sudah dipasang di Fase 4.
   - Kirim satu potongan ke STT (lihat Issue 6.3), lalu cetak transkripnya ke console.
3. Uji: ucapkan "Zare, skip" dan "Zare, putar lagu Tulus" beberapa kali.

### Pertanyaan yang harus dijawab di laporan
- Apakah audio diterima di bawah DAVE? Versi library berapa?
- Berapa latensi total, dari selesai bicara sampai transkrip keluar?
- Seberapa akurat transkripnya? Apakah "Zare" sering salah dengar (jadi "sare", "jare", "zara")? Catat variasinya untuk Issue 6.4.
- Perkiraan biaya per jam pemakaian, berdasarkan harga resmi provider saat ini.

### Kalau gagal
Laporkan error dan temuannya ke Reza, lalu **hentikan fase ini**. Alternatif yang bisa didiskusikan: menunggu dukungan library, atau mengganti fitur dengan cara lain.

### Kriteria selesai
- [ ] Transkrip "Zare skip" muncul di console dari ucapan di voice, **atau** ada laporan kegagalan yang jelas.

---

## Issue 6.1: `/dengar on` / `/dengar off`

### Spesifikasi
- `/dengar on`:
  - User harus berada di voice channel (pakai guard dari Fase 4).
  - Kalau Zare belum di voice, Zare join. Kalau sudah (misal sedang memutar musik), pakai **koneksi yang sama**, karena satu bot hanya bisa berada di satu voice channel per server.
  - **Wajib mengumumkan** di chat teks voice channel itu (dan di channel tempat command dipakai): "🔴 **Zare sedang mendengarkan** di channel ini. Bilang 'Zare, ...' untuk memberi perintah. Suara tidak direkam atau disimpan. Matikan dengan `/dengar off`."
  - (Disarankan) Ubah status atau nickname Zare jadi misalnya "Zare 🔴" selama mendengarkan, supaya terlihat di daftar member voice.
- `/dengar off`: berhenti memproses audio, lalu umumkan "⚪ Zare berhenti mendengarkan." Musik **tetap** berjalan.
- **Mati otomatis** dalam kondisi berikut:
  - Tidak ada perintah suara selama **10 menit**.
  - Zare keluar dari voice (auto-leave atau `/leave`).
  - Bot restart (mode dengar **tidak** disimpan, selalu mulai dalam keadaan mati).
- Siapa yang boleh menyalakan: semua member yang berada di voice tersebut.

### Rencana implementasi
- State "sedang mendengar" disimpan **per server** di memori, misal `Map<guildId, ListenerSession>`.
- Koneksi voice yang dibuat discord-player bisa diambil lewat fungsi milik `@discordjs/voice` untuk mencari koneksi per guild. Pastikan versi `@discordjs/voice` yang dipakai discord-player **sama** dengan yang di-import di kode ini, karena kalau ada dua salinan library, koneksinya tidak akan ditemukan.
- Pengaturan `selfDeaf` dari Fase 4 harus bisa diubah menjadi `false` saat mode dengar aktif.

### Kriteria selesai
- [ ] On, off, dan mati otomatis setelah 10 menit berjalan.
- [ ] Pengumuman selalu muncul saat mode dengar menyala.
- [ ] Musik tetap jalan saat mode dengar dinyalakan atau dimatikan.

---

## Issue 6.2: Penerima audio dan pemotongan ucapan

### Spesifikasi
- File: `src/voice/receiver.js`.
- Saat mode dengar aktif, setiap kali seorang user **mulai bicara**:
  - Abaikan bot (termasuk Zare sendiri).
  - Abaikan user yang sedang punya potongan audio aktif. Satu user satu potongan pada satu waktu.
  - Kumpulkan audionya **di memori** sampai hening sekitar **800 ms**.
- Batasan potongan:
  - **Minimal 0,5 detik**. Lebih pendek dari itu dibuang (batuk, klik).
  - **Maksimal 8 detik**. Lebih panjang dipotong dan dibuang, karena perintah suara itu pendek. Ini juga membatasi biaya.
- Potongan yang valid diteruskan ke antrean STT (Issue 6.3) bersama `userId` dan `guildId`.
- **Tidak ada yang ditulis ke disk.** Buffer dilepas segera setelah diproses.

### Rencana implementasi
- Alur: paket Opus → decoder → PCM 48 kHz stereo → konversi ke 16 kHz mono (atau format lain yang diminta STT) → buffer.
- Batasi pemrosesan STT paralel, misal maksimal 2 potongan bersamaan per server. Potongan lain menunggu, dan kalau antrean terlalu panjang potongan lama dibuang. Ini mencegah lonjakan biaya kalau banyak orang bicara sekaligus.
- Tangani stream yang error atau user yang keluar voice di tengah bicara: bersihkan buffer tanpa crash.

### Kriteria selesai
- [ ] Potongan ucapan terdeteksi per user, dan batas min/maks berlaku.
- [ ] Tidak ada file audio yang dibuat di disk (cek folder project dan folder temp).

---

## Issue 6.3: Speech-to-text

### Spesifikasi
- File: `src/voice/stt.js`, fungsi `transcribe(audioBuffer)` → `{ text, confidence? }`.
- Provider dipilih dari hasil spike: **Whisper API** (OpenAI) atau **Deepgram**, sesuai PRD. Keduanya mendukung Bahasa Indonesia.
- Bahasa diset tetap ke **Indonesia** (`id`), jangan deteksi otomatis. Ini lebih akurat dan lebih cepat.
- Kalau provider mendukung *keyword boosting* atau prompt, masukkan kata "Zare" dan istilah perintah (putar, skip, stop, jeda, volume) supaya lebih sering terdengar dengan benar.
- Timeout request **5 detik**. Kalau gagal atau timeout, abaikan potongan itu, catat warning, dan jangan retry (perintah suara yang terlambat tidak berguna).
- API key disimpan di `.env` dengan nama variabel baru (misal `STT_API_KEY`), ditambahkan juga ke `.env.example` (kosong) dan ke validasi `config.js` sebagai variabel **opsional**. Kalau kosong, `/dengar` membalas "Fitur suara belum dikonfigurasi."
- Dependency SDK provider: **minta persetujuan**. Kalau API-nya cukup dipanggil lewat `fetch` bawaan Node 22, lebih baik tanpa SDK.

### Alternatif gratis (catat saja, jangan dikerjakan sekarang)
- Whisper lokal (misal whisper.cpp) bisa jalan tanpa biaya API, tapi berat untuk CPU VPS kecil dan menambah latensi. Pertimbangkan kalau biaya API jadi masalah.

### Kriteria selesai
- [ ] Transkrip Bahasa Indonesia keluar untuk potongan valid, dan kegagalan provider tidak membuat bot crash.

---

## Issue 6.4: Deteksi kata panggilan dan parser perintah

### Spesifikasi
- File: `src/voice/intentParser.js`, berupa fungsi **murni**: input teks, output `{ intent, args }` atau `null`. Karena murni, fungsi ini gampang diuji dengan daftar contoh.
- **Normalisasi teks:** huruf kecil, hapus tanda baca, rapikan spasi.
- **Kata panggilan:** teks harus **diawali** "zare" atau variasi salah dengar yang tercatat di spike (misal "sare", "jare", "zara", "zarre"). Simpan daftar variasi di satu konstanta supaya gampang ditambah. Kalau tidak diawali kata panggilan, **abaikan seluruhnya**.
- **Peta perintah** berbasis kata kunci (tanpa AI/LLM di versi ini):

| Intent | Contoh ucapan | Args |
|---|---|---|
| `play` | "zare putar tulus hati-hati di jalan", "zare puter ...", "zare play ..." | sisa teks sebagai query |
| `skip` | "zare skip", "zare lewati", "zare lagu berikutnya", "zare next" | - |
| `pause` | "zare jeda", "zare pause", "zare stop dulu" | - |
| `resume` | "zare lanjut", "zare lanjutkan", "zare resume" | - |
| `stop` | "zare stop", "zare berhenti", "zare matikan musik" | - |
| `volume` | "zare volume 50", "zare volume lima puluh", "zare kecilin", "zare gedein" | angka, atau naik/turun 10 |
| `ajak` | "zare ajak squad malam" | nama squad |

- Hati-hati dengan perintah yang mirip: "stop dulu" berarti **pause**, sedangkan "stop" saja berarti **stop**. Cocokkan pola yang lebih spesifik lebih dulu.
- Angka yang diucapkan sebagai kata ("lima puluh") dikonversi ke angka untuk rentang 0 sampai 100.
- Ucapan yang diawali "zare" tapi perintahnya tidak dikenali → intent `unknown`, supaya Zare bisa membalas "Nggak ngerti" (Issue 6.5).

### Kriteria selesai
- [ ] Ada daftar contoh kalimat (minimal 30) beserta hasil yang diharapkan, dan parser lolos semuanya. Dijalankan lewat test sederhana, misal test runner bawaan Node (`node --test`), tanpa dependency tambahan.

---

## Issue 6.5: Eksekusi perintah dan umpan balik

### Spesifikasi
- File: `src/voice/commandRunner.js`. Memetakan intent ke **service yang sudah ada**:
  - `play`, `skip`, `pause`, `resume`, `stop`, `volume` → `musicService` (Fase 4).
  - `ajak` → `inviteService.sendInvites` dengan anggota squad milik **user yang bicara** (Fase 3).
- **Izin sama dengan slash command:** pembicara harus satu voice dengan Zare (guard `canControl`), dan semua batasan (anti-spam ajakan, batas antrean) tetap berlaku karena memakai service yang sama.
- **Moderasi TIDAK bisa lewat suara** (kick, ban, timeout, role, dll.). Suara bisa ditiru atau salah dengar, dan aksi berat butuh konfirmasi tertulis.
- **Umpan balik** dikirim sebagai teks di chat voice channel:
  - Berhasil: "🎤 **Reza**: '*skip*' → ⏭️ Lagu di-skip."
  - Tidak dikenali: "🎤 **Reza**: '*zare beliin cilok*' → 🤔 Nggak ngerti. Coba: putar, skip, jeda, lanjut, stop, volume."
  - Ditolak: tampilkan alasan dari guard atau service.
- Untuk mencegah spam chat, umpan balik "Nggak ngerti" dari user yang sama hanya dikirim maksimal 1 kali per 30 detik.
- (Nanti, bukan sekarang) Balasan suara (TTS) dari Zare.

### Kriteria selesai
- [ ] "Zare, skip", "Zare, putar <judul>", "Zare, volume 30", dan "Zare, ajak squad <nama>" berfungsi dari voice.
- [ ] Perintah moderasi lewat suara tidak mungkin dijalankan.

---

## Issue 6.6: Privasi, biaya, dan batasan

### Checklist privasi (wajib)
- [ ] Mendengar **hanya** saat `/dengar on`, dan selalu diumumkan.
- [ ] Audio **tidak pernah** ditulis ke disk, tidak di-log, dan tidak disimpan setelah ditranskrip.
- [ ] Transkrip hanya dicatat di log untuk ucapan yang diawali kata panggilan. Ucapan lain langsung dibuang dan **tidak** dicatat.
- [ ] Mati otomatis setelah 10 menit tanpa perintah.
- [ ] (Disarankan) `/dengar abaikan-aku`: member bisa meminta audionya tidak pernah diproses Zare. Disimpan di tabel `dm_settings` atau tabel baru lewat **migrasi baru**.
- [ ] README menjelaskan fitur ini apa adanya, termasuk bahwa audio dikirim ke provider STT pihak ketiga.

### Batasan biaya
- Batas penggunaan STT per hari (misal total 60 menit audio). Kalau tercapai, matikan mode dengar dan umumkan "Kuota suara hari ini habis."
- Catat total durasi audio yang dikirim ke STT per hari di log.

### Kriteria selesai
- [ ] Semua checklist privasi di atas terpenuhi dan diperiksa bersama Reza.

---

## Ringkasan Struktur Akhir Fase 6

```
src/
├── commands/voice/dengar.js
└── voice/
    ├── session.js        # state mode dengar per server + auto-off
    ├── receiver.js       # terima audio dan potong ucapan
    ├── stt.js            # speech-to-text
    ├── intentParser.js   # teks → intent (fungsi murni, ada test)
    └── commandRunner.js  # intent → service
```

## Cara Uji Manual Fase 6

1. `/dengar on` → pengumuman muncul.
2. Putar musik, lalu bilang "Zare, skip" → lagu ter-skip dan umpan balik muncul di chat.
3. Bilang "Zare, kick Budi" → tidak dijalankan.
4. Ngobrol biasa tanpa "Zare" → tidak ada reaksi dan tidak ada di log.
5. Diam 10 menit → mode dengar mati sendiri.
6. Cek folder project dan folder temp: tidak ada file audio.

Setelah fase ini selesai: **berhenti** dan jelaskan ke Reza.
