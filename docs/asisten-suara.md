# Asisten Suara

Bilang "Zare, ..." di voice channel untuk mengontrol musik atau mengajak squad.

> **Status: eksperimental, belum diuji di server.** Menerima audio tidak didukung resmi oleh Discord dan bisa rusak sewaktu-waktu. Jalankan spike di bawah dulu.

## Privasi

- Zare hanya mendengar setelah `/dengar on`, dan mengumumkannya di chat voice channel (juga ke orang yang baru gabung).
- Setiap ucapan 0,5 sampai 8 detik di channel itu, **termasuk obrolan biasa**, dikirim ke **Groq** (pihak ketiga) untuk ditranskrip. Zare baru tahu ucapan itu perintah setelah ditranskrip.
- Zare tidak menulis audio ke disk dan tidak menyimpannya. Transkrip hanya masuk log kalau diawali "Zare".
- `/dengar abaikan-aku`: suara kamu tidak pernah dikirim. `/dengar dengar-aku` untuk membatalkan.
- Mati sendiri setelah 10 menit tanpa perintah, saat Zare keluar atau dipindah dari voice, dan setelah restart.

## Setup

1. Buat API key gratis di <https://console.groq.com/keys>.
2. Isi `STT_API_KEY` di `.env`. Kalau kosong, `/dengar on` menjawab "Fitur suara belum dikonfigurasi."
3. `npm run deploy` untuk mendaftarkan `/dengar`.

## Spike (wajib sebelum dipakai)

Matikan bot, lalu `node scripts/spike-dengar.js <ID voice channel>`. Ucapkan "Zare, skip" dan "Zare, putar lagu Tulus" beberapa kali. Catat:

- apakah transkrip muncul (ini membuktikan audio terbaca di bawah enkripsi DAVE),
- latensinya,
- variasi salah dengar "Zare" (tambahkan ke `WAKE_WORDS` di `src/voice/intentParser.js`).

## Perintah

| Ucapan | Hasil |
|---|---|
| Zare, putar <judul> | Putar atau masukkan ke antrean |
| Zare, skip / next | Lewati lagu |
| Zare, jeda / stop dulu | Jeda |
| Zare, lanjut | Lanjutkan |
| Zare, stop | Hentikan musik |
| Zare, volume 30 / kecilin / gedein | Atur volume |
| Zare, ajak squad <nama> | Ajak squad milik kamu |

Moderasi (kick, ban, timeout, role) tidak bisa lewat suara.

`/stop`, "Zare, stop", dan `/leave` membuat Zare keluar voice, jadi mode dengar ikut mati.

## Batasan

- Zare membatasi 60 menit audio per hari. Free tier Groq juga punya batas sendiri (cek di console Groq); kalau terlampaui, ucapan diabaikan, Zare memberi tahu di chat (maksimal sekali per menit), dan warning masuk log.
- Penerima audio bergantung pada detail internal `@discordjs/voice` dan `discord-voip`. Uji ulang setelah upgrade salah satunya.
