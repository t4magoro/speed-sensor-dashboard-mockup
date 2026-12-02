# Speed Monitoring · Arus Kendaraan
Dasbor pemantauan kecepatan kendaraan (Uniguard Speed Monitoring System) untuk PT Great Giant Pineapple. Dasbor membaca data dari server Laravel; selama perangkat radar belum terpasang, simulator di server mengirim lintasan kendaraan seperti perangkat sungguhan.

![image info](./src/assets/evidence/dashboard.png)

| Bagian | Isi |
| --- | --- |
| `src/` | Dasbor: React, TypeScript, TanStack, Tailwind CSS, shadcn/ui |
| `backend/` | API: Laravel 13 (PHP 8.3), SQLite saat pengembangan, MySQL di server |
| `deploy/`, `.github/workflows/ci.yml` | Tes, build, dan deploy ke cPanel lewat SSH |

## Jalankan secara lokal (Docker saja)

Sekali, untuk memasang paket, menyiapkan database, dan mengisi data demo (paket PHP dan Node disimpan di volume Docker `vendor` dan `node_modules`, bukan di folder proyek, karena membaca ribuan file lewat folder bersama Docker Desktop sangat lambat):

```sh
docker compose run --rm php composer setup
```

```sh
docker compose run --rm php php artisan db:seed
```

```sh
docker compose run --rm node npm ci
```

Lalu setiap kali:

```sh
docker compose up
```

Buka [demo lokal](http://localhost:5173/). Layanan `sim` mengisi lintasan baru setiap beberapa detik dan melengkapi jam yang terlewat saat komputer mati (paling lama 7 hari).

Tes dan build:

```sh
docker compose run --rm php php artisan test
```

```sh
docker compose run --rm php vendor/bin/pint --test
```

```sh
docker compose run --rm node npm test
```

```sh
docker compose run --rm node npm run build
```

Tes browser (Playwright) memakai server Laravel dan database `e2e.sqlite` sendiri, tanpa simulator, jadi tidak mengubah data demo lokal:

```sh
docker compose run --rm e2e
```

Server tes tetap berjalan untuk putaran berikutnya; untuk menghentikannya:

```sh
docker compose --profile e2e rm -sf e2e-api
```

## Akun demo

Pilih akun di halaman masuk atau masukkan email di bawah. Semua akun demo memakai kata sandi `demo123`.

| Peran | Email |
| --- | --- |
| Admin | `admin@demo.local` |
| HSE | `hse@demo.local` |
| Viewer | `viewer@demo.local` |

Admin dapat memulihkan data demo di **Retensi data**. Data awal berasal dari `src/data/demo/fixtures.ts`; setelah mengubahnya, jalankan `docker compose run --rm node npm run seed:export` agar `backend/database/demo-seed.json` ikut berubah.

## API perangkat

Setiap titik pantau (P01–P04) adalah satu perangkat: radar, papan LED, kamera, dan controller. Perangkat masuk dengan token miliknya sendiri. Buat token di server (token lama langsung tidak berlaku):

```sh
php artisan point:token P01
```

Kirim sebagai `Authorization: Bearer <token>`. Semua waktu dalam ISO 8601 dengan zona waktu (`2026-12-02T14:32:05+07:00`).

### `POST /api/device/heartbeat`

Kirim setiap 60 detik. Titik dianggap offline setelah 3 menit tanpa kabar.

```json
{ "radar": "Normal" }
```

`radar`: `Normal`, `Siaga` (radar hidup, tidak ada target), atau `Gangguan` (radar tidak merespons).

Balasan berisi pengaturan yang harus dipakai perangkat. Perangkat menyimpannya dan tetap memakainya saat offline. Pengaturan yang disimpan di dasbor saat titik offline baru aktif pada heartbeat berikutnya.

```json
{
  "config": {
    "limit": 20, "tolerance": 5, "lanes": { "2": { "limit": 25 } }, "allowed": "Menuju",
    "captureSpeed": true, "captureWrong": true, "warning": "PELAN!", "idle": "BATAS", "language": "id",
    "brightness": 75, "brightnessMode": "auto", "scheduleMode": "time", "scheduleStart": "06:00", "scheduleEnd": "22:00",
    "idleDisplay": "limit", "showFaces": true, "minDisplaySpeed": 8
  }
}
```

### `POST /api/device/passes`

Satu lintasan kendaraan = kecepatan puncak satu kendaraan. Perangkat menyimpan lintasan di antrean lokal (SQLite) dan mengirimnya, terlama dulu, paling banyak 500 per permintaan.

```json
{
  "passes": [
    {
      "uid": "P01-000123",
      "time": "2026-12-02T14:32:05+07:00",
      "speed": 31.5,
      "direction": "approaching",
      "distance": 26,
      "lane": 2,
      "track": "2341",
      "plate": "B 1234 XY"
    }
  ]
}
```

| Kolom | Wajib | Isi |
| --- | --- | --- |
| `uid` | ya | ID unik buatan perangkat (maks. 64 karakter). Lintasan dengan `uid` yang sudah diterima diabaikan, jadi aman dikirim ulang. |
| `time` | ya | Waktu kecepatan puncak. Waktu di masa depan atau sebelum 2020 diganti waktu server. |
| `speed` | ya | Kecepatan puncak, km/j. |
| `direction` | ya | `approaching` (menuju papan) atau `receding` (menjauh). |
| `distance` | ya | Jarak kendaraan saat kecepatan puncak, meter. |
| `lane`, `track` | Paket Advanced | Lajur virtual (1–8) dan nomor track dari radar TSR40. |
| `plate` | kamera LPR | Plat hasil baca kamera. Bacaan asli ini tetap disimpan walau HSE mengoreksinya. |
| `photo` | pelanggaran | Foto JPEG maks. 2 MB. Kirim sebagai `multipart/form-data` (`passes[0][photo]`); tanpa foto, JSON biasa cukup. |

Server menentukan batas dan toleransi (umum atau per lajur) dari pengaturan titik, menandai `Melebihi batas` bila kecepatan > batas + toleransi dan `Melawan arah` bila arah tidak diizinkan, lalu membuat kasus pelanggaran.

Balasan: `{ "accepted": 1, "duplicates": 0 }`.

| Status | Arti bagi perangkat |
| --- | --- |
| 200 | Diterima. Hapus dari antrean. |
| 401 | Token salah. Simpan dan coba lagi nanti. |
| 422 | Data rusak. Buang batch ini (mengirim ulang tidak akan berhasil). |
| lainnya | Simpan dan coba lagi nanti. |

## Deploy

Push ke `main` menjalankan tes dan build. Jika lulus, GitHub Actions mengirim `backend/` (dengan dasbor di `backend/public/app`) ke cPanel lewat SSH, menjalankan `deploy/activate.sh`, lalu memeriksa `/api/health`. Jika versi baru tidak menjawab, versi sebelumnya dipulihkan.

Secrets: `DEPLOY_HOST DEPLOY_PORT DEPLOY_USER DEPLOY_KEY DEPLOY_KNOWN_HOSTS`.

Sekali di server sebelum deploy pertama: buat database MySQL, isi `~/speed-demo/shared/.env` (dari `backend/.env.example`: `APP_KEY`, `APP_URL`, `DB_*`, `APP_ENV=production`, `APP_DEBUG=false`). Setelah deploy pertama, dari `~/speed-demo/app`:

```sh
php artisan db:seed --force
```

Simulator di server berjalan dari cron cPanel setiap menit:

```sh
cd ~/speed-demo/app && php artisan sim:run --for=55 >/dev/null 2>&1
```
