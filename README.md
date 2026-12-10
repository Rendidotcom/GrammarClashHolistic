# TechOnline

MMORPG berbasis web tentang perjalanan teknologi dari era tradisional hingga kecerdasan buatan.

## Fitur

- Akun pemain dan progres tersimpan secara lokal
- XP, level, mata uang, dan pekerjaan dunia
- Pohon teknologi dari batu hingga AI
- Inventaris barang dan alat
- Rumah permanen serta sewa hotel
- Pembelian dan penggunaan kendaraan
- Dunia 3D interaktif dengan kontrol klik/tap
- Eksplorasi sumber daya dan proses bertani bertahap
- Multiplayer, chat, perdagangan, dan kantor pos melalui WebSocket
- Hewan buas, pertarungan, loot, kesehatan, dan respawn
- Senjata bertahap dari tongkat batu hingga laser
- Pakaian dan armor dengan nilai pertahanan
- Batas 10 pemain per zona Hutan Fajar
- Musik dan efek pertarungan dengan kontrol on/off

## Menjalankan

```bash
bun install
bun run dev
```

Untuk multiplayer pada deployment terpisah, set environment variable berikut pada frontend:

```bash
VITE_WORLD_WS_URL=wss://backend-domain.example/ws
```

Untuk penyimpanan permanen, set environment variable backend:

```bash
DATABASE_URL=postgresql://USER:PASSWORD@HOST:5432/DATABASE
PGSSLMODE=require
```

Saat `DATABASE_URL` tersedia, server membuat tabel PostgreSQL secara otomatis dan menyimpan
ekonomi pemain, chat, serta paket. Tanpa variabel tersebut, server memakai penyimpanan sementara
dalam memori untuk pengembangan lokal.

Backend WebSocket dijalankan dengan `bun run dev` atau `bun run start`. Deployment Vercel
menyajikan frontend statis; koneksi WebSocket persisten memerlukan host backend yang mendukung
WebSocket, seperti Railway, Render, atau VPS.