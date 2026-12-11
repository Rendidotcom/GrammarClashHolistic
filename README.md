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
- Dunia 3D interaktif dengan kontrol klik/tap & radar kolam/pemain
- Eksplorasi sumber daya dan proses bertani bertahap
- Multiplayer & chat melalui WebSocket maupun fallback HTTP sync/chat untuk serverless
- Senjata bertahap dari tongkat batu hingga laser
- Pakaian dan armor dengan nilai pertahanan
- Musik dan efek pertarungan dengan kontrol on/off

## Menjalankan

```bash
npm install
npm run dev
```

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
   - Pastikan `api/index.ts` tetap **mandiri** (hanya mengimpor modul Node bawaan dan dependensi server murni seperti `express` dan `pg`) serta diuji dengan `node --experimental-strip-types`.
3. **Autentikasi, Sesi Ganda & Chat Serverless**
   - Login/buat akun memakai `POST /api/auth/enter` dengan token sesi bertanda tangan HMAC, validasi `PIN Pemulihan`, dan pencegahan pemakaian ID yang sama secara bersamaan.
   - Saat WebSocket tidak tersedia (seperti pada hosting serverless Vercel), klien otomatis memakai sinkronisasi HTTP (`/api/world/sync`) dan kirim pesan HTTP (`/api/world/chat`).
4. **Akses Publik Preview/Domain Vercel (`401`)**
   - Jika tautan Vercel memunculkan halaman login Vercel (`401`), matikan **Deployment Protection** pada pengaturan proyek Vercel agar pemain publik bisa langsung masuk.
5. **WebSocket Penuh (Opsional)**
   - Backend WebSocket penuh (duel real-time, perdagangan langsung, dan kantor pos) dijalankan melalui `npm run start` (`server.ts`) di host yang mendukung WebSocket persisten (Railway, Render, atau VPS).