# Riset: Spotify dan Kalender (Issue 7.6)

> Catatan: fitur musik (Fase 4) sudah dihapus dari Zare. Bagian Spotify di bawah hanya arsip.

Dicek 7 Desember 2026. Belum ada implementasi, keputusan ada di Reza.

## Spotify

Spotify tidak memberi audio ke bot. Yang bisa dilakukan hanya membaca info lagu dari link, lalu memutar lagu yang mirip dari sumber lain ("bridge").

**Dukungan di library Fase 4** (`@discord-player/extractor` 7.2.0, dibaca dari kode yang terpasang):

- Sudah ada `SpotifyExtractor`, tapi Fase 4 sengaja hanya mendaftarkan SoundCloud.
- Link **satu lagu** dibaca lewat paket `spotify-url-info` (mengambil dari halaman Spotify, tanpa API key).
- **Playlist/album** dibaca lewat Web API, memakai `DP_SPOTIFY_CLIENT_ID` dan `DP_SPOTIFY_CLIENT_SECRET`. Tanpa itu library mencoba token anonim dari alamat tidak resmi, yang bisa mati kapan saja.
- Audionya diambil dari SoundCloud, jadi bisa salah versi (cover, remix) atau tidak ketemu.

**Syarat dari Spotify:** sejak Februari 2026, aplikasi *Development Mode* mengharuskan pemiliknya berlangganan Premium, dan endpoint playlist ikut berubah. Apakah extractor 7.2.0 masih bisa membaca playlist setelah perubahan itu **belum diuji**. Developer Policy juga membatasi pemindahan data Spotify ke layanan lain.

| Pilihan | Kompleksitas | Biaya | Catatan |
|---|---|---|---|
| A. Link satu lagu Spotify di `/play` | Kecil (daftarkan extractor) | Gratis | Bergantung pada scraping, bisa rusak |
| B. A + playlist/album | Kecil–sedang | Premium pemilik app | Wajib diuji dulu, ada risiko aturan |
| C. Tampilkan lagu yang sedang didengar member | Kecil | Gratis | Lewat Presence (sudah aktif di 7.5), tanpa API Spotify. Hanya jika member menampilkan aktivitas Spotify |
| D. Tidak diintegrasikan | - | - | `/play` pakai judul lagu seperti sekarang |

**Rekomendasi:** C kalau yang dicari "lagi dengerin apa". Kalau yang dicari memutar link, coba A dulu. Lewati B.

## Kalender

| Pilihan | Kompleksitas | Biaya | Catatan |
|---|---|---|---|
| A. Google Calendar per member | Besar | API gratis, tapi butuh server web + domain | OAuth per user, simpan token tiap member (data sensitif), verifikasi aplikasi Google |
| B. Discord Scheduled Events | Kecil–sedang | Gratis | Dibuat bot, muncul di Discord member, ada tombol "Tertarik". discord.js yang terpasang sudah mendukung pengulangan (`recurrenceRule`). Zare butuh izin Create Events |
| C. Tidak diintegrasikan | - | - | `/jadwal` (7.3) sudah mengingatkan di channel |

**Rekomendasi:** C dulu. Kalau member ingin lihat jadwal mendatang, pilih B: buat satu event berulang per jadwal `/jadwal`. Hindari A.

## Sumber

- [TechCrunch: perubahan Developer Mode Spotify (Februari 2026)](https://techcrunch.com/2026/02/06/spotify-changes-developer-mode-api-to-require-premium-accounts-limits-test-users/)
- [Spotify Developer Policy](https://developer.spotify.com/policy/)
