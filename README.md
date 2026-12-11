# TechOnline

MMORPG berbasis web tentang perjalanan teknologi dari era tradisional hingga kecerdasan buatan.

## Fitur

- Dunia bulat mulus tanpa ujung (*wrapping*) yang otomatis meluas setiap kelipatan 10 pemain
- Pembagian zona alam: **Desa Damai (Zona Aman)**, Alam Bebas Nusantara, dan **Pegunungan Berbahaya** khusus hewan buas (`Serigala Puncak Kabut`, `Beruang Cadas`, `Macan Kabut`, `Babi Hutan`)
- Kolam & telaga berisi 6 spesies ikan aneh yang dapat dipancing langsung menggunakan **Joran Pancing Bambu** maupun **Joran Pancing Logam**
- Tab **Ensiklopedia Alam** berisi catatan sains biologi, ekologi, dan panduan keselamatan alam
- Akun pemain (ID Perintis + PIN Pemulihan + perlindungan sesi ganda) dan progres tersimpan
- XP, level, mata uang, dan pekerjaan dunia
- Pohon teknologi dari batu hingga AI
- Inventaris barang, kerajinan, memasak hasil pancingan, dan alat
- Rumah permanen serta sewa hotel
- Pembelian dan penggunaan kendaraan
- Dunia 3D interaktif dengan kontrol klik/tap, radar kolam/pemain, serta siklus siang-malam
- **Visual Prosedural Tahap 2**: Sky dome shader + bintang malam, lapisan pegunungan/awan paralaks, palet warna harmonis 5 area (`Desa`, `Hutan`, `Tepian Sungai/Pasir`, `Gua/Tambang`, `Pegunungan`), 5 partikel cuaca (kelopak bunga, kunang-kunang, debu cahaya, salju, hujan), post-processing GPU `Bloom + Vignette`, animasi UI halus, dan 4 jurus elemen (`Api [Z]`, `Es [X]`, `Petir [C]`, `Sembuh [V]`)
- Eksplorasi sumber daya dan proses bertani bertahap
- Multiplayer & chat melalui WebSocket maupun fallback HTTP sync/chat untuk serverless
- **Proteksi Chat Ramah Anak & Adab**: Moderasi anti-kata kasar, anti-leet-speak, dan anti-perundungan di sisi klien, `server.ts`, maupun `api/index.ts`
- Senjata bertahap dari tongkat batu hingga laser
- Pakaian dan armor dengan nilai pertahanan
- **Musik BGM & SFX Prosedural (Tahap 1)**: 10 track BGM melodi utama **Seruling** dengan tempo & ketegangan terkendali, suara alam ambient, mixer volume terpisah (`Master`, `BGM`, `SFX`, `Alam`), serta SFX jurus elemen

## Menjalankan & Verifikasi Pondasi

```bash
npm install
npm run dev
```

Sebelum melakukan push Git atau deploy ke Vercel, kunci kestabilan aplikasi dengan menjalankan pemeriksaan otomatis menyeluruh:

```bash
npm run verify
```

Perintah `npm run verify` otomatis menguji:
1. Typecheck (`tsc --noEmit`) & build produksi (`vite build`)
2. Kontrak routing `vercel.json` dan kemandirian fungsi serverless `api/index.ts` (bebas impor relatif ke `../src/` agar tidak `500` di Vercel)
3. Pengujian langsung API `/api/health`, `/api/auth/enter`, dan penolakan kata kasar pada `/api/world/chat` di runtime Node ESM
4. Kesiapan 10 track BGM seruling, filter moderasi ramah anak, pembagian zona aman/berbahaya, dan palet visual area

Untuk multiplayer pada deployment terpisah, set environment variable berikut pada frontend:

```bash
VITE_WORLD_API_URL=https://backend-domain.example
VITE_WORLD_WS_URL=wss://backend-domain.example/ws
```

Untuk penyimpanan permanen, set environment variable backend:

```bash
DATABASE_URL=postgresql://USER:PASSWORD@HOST:5432/DATABASE
PGSSLMODE=require
```

Saat `DATABASE_URL` tersedia, server membuat tabel PostgreSQL secara otomatis dan menyimpan
akun, ekonomi pemain, chat, serta paket. Tanpa variabel tersebut, server memakai penyimpanan
sementara dalam memori untuk pengembangan lokal.

## Catatan Perbaikan & Deploy Vercel

Agar error seperti `404`, `401`, dan `500 FUNCTION_INVOCATION_FAILED` tidak terulang saat deploy ke Vercel:

1. **Routing API & SPA (`vercel.json`)**
   - Semua rute `/api/*` diarahkan ke `/api/index`, sedangkan rute lain ke `/index.html` dengan pengecualian `(?!api/)` agar endpoint API tidak mengembalikan HTML `404`.
2. **Fungsi Serverless Mandiri (`api/index.ts`)**
   - `package.json` memakai `"type": "module"`. Di runtime Node ESM Vercel, impor relatif tanpa ekstensi ke `../src/...` atau impor pustaka UI frontend (seperti `lucide-react`) memicu `ERR_MODULE_NOT_FOUND` (`500 FUNCTION_INVOCATION_FAILED`).
   - Pastikan `api/index.ts` tetap **mandiri** (hanya mengimpor modul Node bawaan dan dependensi server murni seperti `express` dan `pg`) serta lolos `npm run verify`.
3. **Autentikasi, Sesi Ganda & Chat Serverless**
   - Login/buat akun memakai `POST /api/auth/enter` dengan token sesi bertanda tangan HMAC, validasi `PIN Pemulihan`, dan pencegahan pemakaian ID yang sama secara bersamaan.
   - Saat WebSocket tidak tersedia (seperti pada hosting serverless Vercel), klien otomatis memakai sinkronisasi HTTP (`/api/world/sync`) dan kirim pesan HTTP (`/api/world/chat`) dengan moderasi ramah anak aktif di server.
4. **Akses Publik Preview/Domain Vercel (`401`)**
   - Jika tautan Vercel memunculkan halaman login Vercel (`401`), matikan **Deployment Protection** pada pengaturan proyek Vercel agar pemain publik bisa langsung masuk.
5. **WebSocket Penuh (Opsional)**
   - Backend WebSocket penuh (duel real-time, perdagangan langsung, dan kantor pos) dijalankan melalui `npm run start` (`server.ts`) di host yang mendukung WebSocket persisten (Railway, Render, atau VPS).