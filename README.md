# Jadwal Kereta - Tugas Akhir Teknologi Web Service

Aplikasi web **Jadwal Kereta** untuk mempublikasikan jadwal kereta, memesan tiket, mengelola pengguna, serta memantau log API. Dibangun tanpa framework dan tanpa Composer: **PHP 8.2 + MySQL/MariaDB + PDO** untuk API, dan **HTML/CSS/JavaScript (ES module) vanilla** untuk client SPA.

- **Nama:** Muhammad Najiyullah
- **NIM:** 22670124
- **Kelas:** R7A - Praktikum Teknologi Web Service (TWS)
- **Objek UTS yang dipertahankan:** `/kereta`
- **Resource kedua:** `/pemesanan` (relasi foreign key ke `kereta` dan `users`)

Setelah aplikasi berjalan (misalnya lewat Docker):

| Bagian | Alamat |
| --- | --- |
| Client SPA | `http://localhost:8080/app/` |
| Dokumentasi Swagger UI | `http://localhost:8080/docs/` |
| Base URL API | `http://localhost:8080` |
| Spesifikasi Swagger 2.0 (OAS 2.0) | `http://localhost:8080/docs/openapi.yaml` |

> Catatan: pada Docker, `/` adalah root API (permintaan ke resource yang tidak terdaftar menghasilkan **404 JSON**). Client berada di `/app/` dan dokumentasi di `/docs/`. Pada mode manual (`php -S ... dev-router.php`), `/` diarahkan otomatis ke `/app/`.

---

## 1. Fitur (F1–F8)

### F1 - Registrasi & Login JWT
- `POST /auth/register`: pendaftaran akun baru. **Role selalu `penumpang`**; field `role`/`is_admin` di body diabaikan. Username unik (`^[A-Za-z0-9]{4,30}$`), email unik, password minimal 8 karakter dan di-hash dengan **bcrypt** (`password_hash`).
- `POST /auth/login`: menerima `username` (boleh juga email) dan `password`, mengembalikan **JWT HS256** (`token`, `token_type: Bearer`, `expires_in`, `user`).
- **Rate limit login:** maksimal `LOGIN_MAX_ATTEMPTS` (default 5) percobaan gagal per kombinasi IP + username/identifier dalam `LOGIN_WINDOW_MINUTES` (default 15 menit). Melebihi ambang → **429** dengan header `Retry-After` dan pesan berapa menit lagi.
- Pesan gagal login seragam (`Username/email atau password salah.`) dan verifikasi hash dummy saat user tidak ditemukan agar waktu respons tidak membocorkan keberadaan akun.
- JWT ditandatangani dengan `JWT_SECRET`, memuat klaim `sub`, `username`, `role`, `iat`, `exp`, `iss`. Algoritma selain HS256 (termasuk `none`) ditolak. `JWT_TTL` dibatasi otomatis ke rentang **60–3600 detik**.

### F2 - Manajemen pengguna & role (admin)
- `GET /users`: daftar pengguna dengan paginasi, pencarian `q` (nama/username/email), filter `role`, dan sort yang di-whitelist (`id`, `nama`, `username`, `role`, `created_at`).
- `PATCH /users/{id}/role`: mengubah role pengguna lain menjadi `admin`, `petugas`, atau `penumpang`. Admin tidak dapat mengubah role akunnya sendiri (422).
- Respons pengguna **tidak pernah memuat password/hash**. Perubahan role langsung berlaku karena role dibaca ulang dari database pada setiap request terautentikasi (token lama tidak perlu diganti).

### F3 - Profil dari token
- `GET /auth/me`: mengembalikan profil pengguna yang sedang login berdasarkan Bearer token (id, nama, username, email, role, created_at) tanpa password.
- Token hilang/rusak/kedaluwarsa/secret salah → **401** dengan pesan Bahasa Indonesia.

### F4 - CRUD `/kereta` dan `/pemesanan`
- `/kereta` (objek UTS, tetap dipertahankan): daftar publik dengan paginasi, pencarian `q`, filter `kelas`, dan sort (`nama_kereta`, `harga`, `jam_berangkat`, `kapasitas`, `kode_kereta`), detail publik, tambah/ubah oleh **admin + petugas**, hapus hanya **admin**.
- Validasi ketat: `kode_kereta` unik (`^[A-Z0-9-]{3,10}$`, duplikat → 409), `kelas` ∈ {Ekonomi, Bisnis, Eksekutif}, koordinat `lat_tujuan`/`lon_tujuan` dalam -90..90 / -180..180, `jam_berangkat`/`jam_tiba` format `HH:MM`, `harga` ≥ 1000, `kapasitas` 1..1000.
- Kereta tidak dapat dihapus jika masih dirujuk pemesanan (FK `ON DELETE RESTRICT` → 409).
- `/pemesanan`: resource kedua dengan FK `user_id → users.id` dan `kereta_id → kereta.id`.
  - `POST /pemesanan` khusus **penumpang**. Server menentukan sendiri `user_id`, `total_harga` (`harga × jumlah_penumpang`), `status` awal (`menunggu`), dan `kode_booking` (`JR-YYYYMMDD-XXXXXX`); field tersebut di body diabaikan.
  - Tanggal keberangkatan: hari ini sampai 90 hari ke depan (zona `Asia/Jakarta`), jumlah penumpang 1–4.
  - **Kapasitas transaksional:** `SELECT ... FOR UPDATE` pada baris kereta di dalam transaksi, lalu menjumlahkan penumpang terpakai pada tanggal yang sama (status selain `dibatalkan`). Kursi tidak cukup → 409 dengan sisa kursi.
  - Respons `POST /pemesanan` menyertakan `info_hari_libur` (nama hari libur nasional bila tanggal yang dipilih libur, atau `null`).
  - Kepemilikan: penumpang hanya bisa melihat/mengubah/menghapus pemesanannya sendiri (milik orang lain → 403).
  - Transisi status penumpang: hanya `menunggu → dibatalkan`, atau mengubah tanggal/jumlah/catatan selama `menunggu`. Setelah `dikonfirmasi`/`dibatalkan` → 409. Hapus oleh penumpang hanya untuk status `dibatalkan`.
  - Petugas: lihat semua pemesanan; `PATCH` status hanya `menunggu → dikonfirmasi`, `menunggu → dibatalkan`, `dikonfirmasi → dibatalkan`; transisi lain → 422; tidak boleh menghapus (403).
  - Admin: lihat semua, `PATCH` status target valid (`menunggu`/`dikonfirmasi`/`dibatalkan`), dan `DELETE` semua pemesanan.

### F5 - Logging API
- Setiap request API dicatat ke tabel `log_api` setelah respons dikirim (`fastcgi_finish_request()` bila tersedia, atau flush) sehingga tidak menambah latensi client.
- Panggilan ke API pihak ketiga (Open-Meteo, Nager.Date) juga dicatat dengan `tipe = pihak_ketiga`, status, dan durasi.
- `GET /logs` khusus **admin**, mendukung paginasi (`limit` maks 100), filter `status`, `username`, `tipe`, dan sort (`id`, `waktu`, `status`, `durasi_ms`).

### F6 - Integrasi API pihak ketiga
- **Open-Meteo** (`/kereta/{id}/cuaca`): cuaca terkini kota tujuan berdasarkan `lat_tujuan`/`lon_tujuan` kereta (suhu, terasa, kelembapan, kecepatan angin, curah hujan, kode & kondisi cuaca WMO berbahasa Indonesia, waktu lokal Asia/Jakarta).
- **Nager.Date** (`/hari-libur?tahun=YYYY`): daftar hari libur nasional Indonesia untuk tahun 2020–2035 (tanggal, nama lokal, nama Inggris, jenis).
- Kedua API **keyless** (tanpa API key) dan **hanya dipanggil dari server** menggunakan cURL; client tidak pernah menghubungi pihak ketiga secara langsung. Open-Meteo juga menerima API key opsional lewat `OPEN_METEO_API_KEY` (lihat Bagian 7); Nager.Date tetap keyless.
- **Cache di database** (`cache_pihak_ketiga`): cuaca 30 menit (`EXTERNAL_CACHE_TTL`, default 1800 detik), hari libur 24 jam. Respons memiliki penanda `diambil_dari: "live" | "cache"`.
- **Fallback:** bila pihak ketiga gagal/timeout, cache lama (kedaluwarsa) dikembalikan dengan `diambil_dari: "cache"` dan `peringatan`. Bila tidak ada cache sama sekali → **503** dengan pesan Bahasa Indonesia. Timeout default 5 detik (`EXTERNAL_TIMEOUT`).

### F7 - Dokumentasi Swagger 2.0 (OAS 2.0), Swagger UI, dan Postman
- `docs/openapi.yaml`: spesifikasi **Swagger 2.0 (OAS 2.0)** lengkap untuk seluruh **18 endpoint** (12 path, parameter path/query/body, contoh, skema respons sukses/gagal, definisi skema di `definitions`, keamanan Bearer JWT lewat `securityDefinitions` tipe `apiKey` di header `Authorization`). Host `localhost:8080`, `basePath: /`, `schemes: [http]`, `consumes`/`produces: application/json`.
- `docs/index.html` + aset Swagger UI yang di-vendor di `docs/swagger-ui/` (tanpa CDN, bisa offline) menyajikan dokumentasi interaktif di `/docs/` dan merender ke-18 operasi dari spesifikasi OAS 2.0 tersebut.
- `postman/Jadwal-Kereta.postman_collection.json`: koleksi **Postman v2.1** berisi **49 request** dalam 6 folder, seluruhnya memiliki `pm.test` (total 60 assertion). Koleksi dapat dijalankan dengan **newman** dan lolos dari database baru.

### F8 - Client SPA vanilla
- Hash router kustom dengan 9 halaman: `#/`, `#/daftar`, `#/login`, `#/beranda`, `#/kereta`, `#/kereta/:id`, `#/pemesanan`, `#/pengguna`, `#/log`. Router mendukung query string di hash (`#/kereta?q=...`), judul dokumen per halaman, scroll ke atas, dan pemindahan fokus ke `<main>` saat rute berganti.
- **Arah desain:** tampilan dirombak mengikuti pola visual aplikasi pemesanan tiket perjalanan modern — biru utama `#0076DC`, gradien hero `#007CFF → #D6E8FF`, oranye CTA `#FF6B35` dan oranye aktif `#FF6900`, tinta `#333`, abu `#666`, garis `#E7ECF3`, latar `#F5F8FC`, sudut membulat, dan bayangan halus. Referensi visual hanya dipakai untuk pola tata letak/warna; tidak ada logo, gambar promo, atau klaim merek pihak ketiga yang disalin.
- **Tipografi & aset lokal:** font **Plus Jakarta Sans** (variable, subset latin, ~27 KB) di `client/assets/fonts/` dengan lisensi SIL OFL 1.1; dua foto WebP lokal (Unsplash) untuk kartu promo, favicon dan dekor hero SVG buatan sendiri, serta ikon SVG inline. Kredit dan sumber lengkap ada di `client/assets/CREDITS.md`. Tanpa CDN, hotlink, atau aset eksternal.
- Sistem gaya dipecah menjadi `tokens.css`, `base.css`, `components.css`, dan `pages.css`; komponen bersama (baris kereta, strip fitur) berada di `components.js`. Kerangka halaman memakai atribut `body[data-route]` untuk penyesuaian per halaman.
- **Navigasi responsif:** di bawah 768px tampil **bottom nav** tetap berisi 4 item (Beranda, Jadwal, Pesanan, Akun) yang memperhitungkan `safe-area-inset-bottom`; mulai 768px bottom nav disembunyikan dan diganti navigasi atas. Menu akun berupa bottom sheet di ponsel dan dialog di desktop, dibuka dari tombol akun di header, item "Akun" pada bottom nav, atau chip akun di desktop. Isinya menyesuaikan role: tamu (Masuk, Daftar, Dokumentasi API), penumpang (Beranda Saya, Pemesanan Saya, Keluar), petugas (+ Kelola Kereta), admin (+ Pengguna & Role, Log API).
- **Beranda publik:** hero gradien full-bleed "Pesan Tiket Kereta", form pencarian yang hanya memakai filter API nyata (kata kunci → `q`, kelas → `kelas`, urutan → `sort`) dan mengarah ke `#/kereta?...`, chip populer (Eksekutif, Ekonomi, Termurah, Yogyakarta), kartu highlight, strip kepercayaan (API, Open-Meteo, Nager.Date), jadwal 6 kereta sebagai carousel scroll-snap di ponsel → 2 kolom tablet → 3 kolom desktop, seksi "Cek ini dulu sebelum bepergian" memakai `featureStrip()`, kartu promo berfoto lokal, serta kartu "Kereta pilihan Anda" bila ada pilihan tersimpan. Aturan kompak memastikan CTA pencarian tetap di atas lipatan dan tidak tertutup bottom nav pada layar sempit/pendek (termasuk 320×568 dan lanskap 844×390).
- **Beranda pengguna:** sapaan dalam kartu gradien biru, tautan akses cepat sesuai role, kartu pemesanan terbaru, panel token, dan strip fitur 01–03 sebagai tiga kolom (`feature-strip--wide`); komponen `featureStrip()` di `components.js` dipakai bersama beranda publik dan beranda pengguna.
- **Daftar kereta:** header gradien biru, filter kata kunci/kelas/urutan dan paginasi tersinkron ke query string hash (`#/kereta?q=...&kelas=...&sort=...&page=...`), skeleton loading, empty state, serta tombol "Pesan"/"Detail". Admin/petugas mengelola kereta lewat `<dialog>` native lebar (`dialog-wide`, menjadi bottom sheet di ponsel) dengan pemetaan error 422 per field; hapus kereta memakai dialog konfirmasi yang aksesibel.
- **Detail kereta:** breadcrumb, header gradien biru, timeline rute dengan durasi, fakta keberangkatan, **cuaca kota tujuan** (Open-Meteo), dan **hari libur nasional tahun berjalan** (Nager.Date) yang dimuat paralel, ditambah panel harga lengket (sticky) di layar lebar.
- **Pemesanan:** penumpang mendapat formulir dengan ringkasan total langsung (harga × jumlah penumpang), tab status, kartu pemesanan dengan ubah inline, serta batalkan/hapus lewat dialog konfirmasi. Admin/petugas mendapat tampilan tabel dengan filter, paginasi, dan aksi sesuai role; di ponsel baris tabel berubah menjadi kartu bertumpuk dengan label per kolom.
- **Pengguna & Role** dan **Log API** (admin): tabel data di layar ≥768px; di ponsel setiap baris menjadi kartu bertumpuk yang labelnya diambil dari atribut `data-label` (tabel log 9 kolom memakai grid 2 kolom di dalam kartu), lengkap dengan avatar inisial, badge role/status, filter, dan paginasi.
- Panel **"Token saya"** di beranda memakai `<details>` yang tertutup secara default: menampilkan token mentah (tombol salin), payload hasil decode (sub, username, role, iss, iat, exp), sisa masa berlaku, dan header JWT.
- Form login/daftar memakai layout dua kolom pada layar ≥900px; di layar lebih kecil form tampil lebih dulu dan kartu pengantar di bawahnya agar tombol utama langsung terlihat di atas lipatan. Tersedia tombol tampil/sembunyikan password, tombol akun uji yang mengisi form saat diklik, dan pemetaan error 422 per field.
- Token disimpan di **`sessionStorage`** (key `jk_token`) dan dikirim lewat header `Authorization: Bearer`. **`localStorage` tidak dipakai.** Pilihan kereta ("Pesan") disimpan di `sessionStorage` (key `jk_pilih_kereta`).
- Saat halaman dimuat, client memanggil `GET /auth/me` bila ada token. Respons **401** (saat load maupun saat request berikutnya) menghapus token/sesi dan mengarahkan pengguna ke `#/login` dengan pesan.
- Error validasi **422** dipetakan per field (pesan di bawah input yang bermasalah); error lain ditampilkan sebagai alert.
- Semua data dinamis dirender dengan `textContent`/node DOM - **tidak ada `innerHTML`** (aman dari XSS).
- Header dan footer memuat teks **"Jadwal Kereta - Muhammad Najiyullah (22670124)"**.
- Tombol **"Pesan"** dari beranda, daftar kereta, dan detail kereta menyimpan pilihan lalu mengarahkan penumpang ke `#/pemesanan`; tamu diarahkan ke `#/login` dan setelah masuk sebagai penumpang langsung dilanjutkan ke pemesanan.
- Tampilan mobile-first dengan lebar konten terpusat maksimal 1240px di desktop (tidak melebar penuh di 1440px): satu kolom di ponsel, grid di tablet/desktop, target sentuh minimal 44px, tabel menjadi kartu dan dialog menjadi bottom sheet di bawah 768px, serta jarak aman di bawah agar footer tidak tertutup bottom nav. Diverifikasi pada lebar 320, 360, 390, 414, 768, 820, 1024, 1280, 1440, 1920, dan lanskap 844×390 tanpa overflow horizontal.
- **Aksesibilitas:** skip-link "Lewati ke konten", landmark `header`/`nav`/`main`/`footer`, `aria-current` pada tautan navigasi aktif, `aria-haspopup`/`aria-controls` pada pemicu menu akun, `aria-invalid`/`aria-describedby` pada field, dialog dengan `aria-labelledby`, fokus terlihat (`:focus-visible`), fokus kembali ke pemicu setelah sheet ditutup, serta dukungan `prefers-reduced-motion`.

---

## 2. Struktur Folder

```text
jadwalkereta-uastws/
├── client/                        # SPA vanilla (F8)
│   ├── index.html                 # Kerangka halaman (skip-link, header, nav atas, bottom nav, main, footer)
│   ├── assets/
│   │   ├── CREDITS.md             # Sumber & lisensi font, foto, dan ilustrasi lokal
│   │   ├── fonts/                 # Plus Jakarta Sans (woff2) + OFL.txt
│   │   └── img/                   # Foto WebP lokal, favicon.svg, hero-decor.svg
│   ├── css/
│   │   ├── tokens.css             # Variabel desain: warna, tipografi, spasi, radius, bayangan, font lokal
│   │   ├── base.css               # Reset, tipografi, utilitas, header, bottom nav, footer, breakpoint
│   │   ├── components.css         # Tombol, kartu, badge, baris kereta, form, tabel, dialog/bottom sheet, toast
│   │   └── pages.css              # Gaya per halaman: beranda, auth, dashboard, detail, pemesanan
│   └── js/
│       ├── main.js                # Boot, cek sesi /auth/me, definisi route, navigasi atas/bawah & sheet akun
│       ├── router.js              # Hash router + query string, guard auth/role, judul & fokus
│       ├── api.js                 # fetch ke API, token sessionStorage, ApiError
│       ├── state.js               # State user di memori + pilihan kereta
│       ├── ui.js                  # Helper DOM aman, ikon SVG, skeleton, toast, dialog, form, format, JWT
│       ├── components.js          # Komponen bersama (baris jadwal kereta, strip fitur 01–03)
│       ├── actions.js             # Aksi tombol "Pesan"
│       └── pages/
│           ├── public.js          # Beranda publik, daftar, login
│           ├── dashboard.js       # Beranda pengguna + panel "Token saya"
│           ├── kereta.js          # Daftar/kelola kereta + detail (cuaca & hari libur)
│           ├── pemesanan.js       # Pemesanan penumpang & pengelolaan admin/petugas
│           └── admin.js           # Pengguna & role + log API
├── database/
│   ├── 01-schema.sql              # Tabel users, kereta, pemesanan, log_api, login_attempts, cache
│   └── 02-seed.sql                # 4 akun uji, 6 kereta, 2 pemesanan
├── docker/
│   └── apache.conf                # Virtual host: DocumentRoot server/public, alias /app & /docs
├── docs/
│   ├── index.html                 # Swagger UI
│   ├── openapi.yaml               # Spesifikasi Swagger 2.0 / OAS 2.0 (18 endpoint)
│   └── swagger-ui/                # Aset Swagger UI lokal (CSS, JS, favicon)
├── postman/
│   └── Jadwal-Kereta.postman_collection.json   # Koleksi Postman v2.1 (49 request)
├── server/
│   ├── public/
│   │   ├── index.php              # Front controller + error handling + logging
│   │   └── .htaccess              # Rewrite ke index.php, teruskan Authorization
│   └── src/
│       ├── routes.php             # Definisi 18 route + role yang diizinkan
│       ├── Router.php             # Pencocokan method/path/parameter
│       ├── Database.php           # Koneksi PDO + helper query/transaction
│       ├── Auth.php               # Ekstraksi token, cek role, username untuk log
│       ├── Jwt.php                # Encode/decode/verifikasi JWT HS256 manual
│       ├── Logger.php             # Log request & pihak ketiga tanpa data sensitif
│       ├── Controllers/           # Auth, User, Kereta, Pemesanan, Eksternal, Log
│       ├── Services/              # HttpClient (cURL), CacheService, OpenMeteo, NagerDate
│       └── Support/               # env, Request, Response, Validator, ApiException
├── .dockerignore                  # Mengecualikan .env, .git, dbdata, node_modules, *.log
├── .env.example                   # Contoh konfigurasi (tanpa rahasia asli)
├── .gitignore                     # .env, *.log, dbdata/, node_modules/
├── dev-router.php                 # Router `php -S` untuk mode manual (meniru Apache; header anti-cache `/app`)
├── Dockerfile                     # php:8.2-apache + pdo_mysql + mod_rewrite + mod_headers
├── docker-compose.yml             # Service api (8080) + db mariadb:11
└── README.md
```

File `.env` **tidak dikumpulkan** dan tidak boleh dibagikan; hanya `.env.example` yang disertakan.

---

## 3. Cara Menjalankan

### 3a. Dengan Docker (utama)

Prasyarat: Docker Engine + Docker Compose v2 (`docker compose`).

```bash
# 1. Siapkan konfigurasi
cp .env.example .env

# 2. Ganti JWT_SECRET dengan nilai acak (wajib untuk produksi/pengumpulan)
openssl rand -hex 32
#    lalu tempel hasilnya ke JWT_SECRET di .env

# 3. Bangun dan jalankan
docker compose up -d --build

# 4. Periksa status (tunggu sampai db "healthy")
docker compose ps
docker compose logs -f api
```

Yang terjadi saat pertama kali dijalankan:
- Image `api` dibangun dari `php:8.2-apache`, ekstensi `pdo_mysql` diinstal, `mod_rewrite` diaktifkan, dan `docker/apache.conf` dipasang sebagai virtual host.
- Container `db` memakai `mariadb:11`, membuat database/user dari `.env`, lalu menjalankan otomatis `database/01-schema.sql` dan `database/02-seed.sql` **hanya saat volume `dbdata` masih kosong**.
- Port host `8080` → container `80` (API + `/app/` + `/docs/`); port host `3307` → container `3306` (opsional untuk diakses dari host).
- `api` menunggu `db` sehat (`depends_on: condition: service_healthy`) sebelum mulai.

Buka:
- Client: `http://localhost:8080/app/`
- Swagger UI: `http://localhost:8080/docs/`
- Cek API: `http://localhost:8080/kereta?limit=2`

Perintah lain:

```bash
docker compose down          # hentikan tanpa menghapus data
docker compose down -v       # hentikan + hapus volume dbdata (seed ulang dari awal)
docker compose restart api   # restart API setelah mengubah .env
```

### 3b. Tanpa Docker (manual / Laragon / XAMPP)

Prasyarat: PHP ≥ 8.2 dengan ekstensi `pdo_mysql` dan `curl`, MySQL/MariaDB (mis. MySQL 8 atau MariaDB 11), serta `openssl` (opsional untuk membuat secret).

1. **Siapkan `.env`:**

   ```bash
   cp .env.example .env
   ```

   Sesuaikan minimal:

   ```dotenv
   DB_HOST=127.0.0.1
   DB_PORT=3306        # sesuaikan port MySQL lokal (Laragon default 3306; XAMPP 3306)
   DB_NAME=jadwal_kereta
   DB_USER=root
   DB_PASSWORD=
   JWT_SECRET=<hasil openssl rand -hex 32>
   ```

   Opsional: isi `OPEN_METEO_API_KEY` bila ingin memakai API key Open-Meteo. Tanpa key, akses gratis Open-Meteo tetap berjalan; Nager.Date tidak membutuhkan key.

2. **Impor database:**

   ```bash
   mysql -u root -p < database/01-schema.sql
   mysql -u root -p < database/02-seed.sql
   ```

   (Di Laragon bisa memakai Terminal Laragon; di XAMPP gunakan `C:\xampp\mysql\bin\mysql.exe` atau phpMyAdmin/HeidiSQL untuk mengimpor kedua file berurutan.)

3. **Jalankan server:**

   ```bash
   # dari root folder proyek
   php -S 127.0.0.1:8080 dev-router.php
   ```

   `dev-router.php` melayani `/app` → `client/`, `/docs` → `docs/`, dan sisanya ke `server/public/index.php`.

4. **Buka:**
   - Client: `http://127.0.0.1:8080/app/`
   - Swagger UI: `http://127.0.0.1:8080/docs/`
   - API: `http://127.0.0.1:8080/kereta`

**Laragon (Apache):** letakkan folder proyek di `C:\laragon\www\jadwalkereta-uastws`. Cara termudah adalah menjalankan `php -S 127.0.0.1:8080 dev-router.php` dari Terminal Laragon. Jika ingin memakai Apache Laragon, buat virtual host yang meniru `docker/apache.conf`: `DocumentRoot` ke `server/public` (dengan `.htaccess`), `Alias /app` ke folder `client`, dan `Alias /docs` ke folder `docs`, lalu akses `http://jadwalkereta.test/app/`.

**Kompatibilitas:** uji fungsional dijalankan dengan PHP 8.5.13 CLI + MySQL 8.0.46 (port 3307), sedangkan target deploy memakai PHP 8.2 + MariaDB 11 (`declare(strict_types=1)`, PDO, tanpa fitur di luar PHP 8.2).

---

## 4. Akun Uji (Seed)

| Nama | Username | Email | Password | Role |
| --- | --- | --- | --- | --- |
| Administrator | `admin` | `admin@jadwalkereta.test` | `admin123` | admin |
| Petugas Stasiun | `petugas` | `petugas@jadwalkereta.test` | `petugas123` | petugas |
| Penumpang Uji | `penumpang` | `penumpang@jadwalkereta.test` | `penumpang123` | penumpang |
| Rina Kartika | `rina` | `rina@example.com` | `rina1234` | penumpang |

Password seed disimpan sebagai hash bcrypt di `database/02-seed.sql`. Akun ini hanya untuk demo dan pengujian.

**Data seed lain:**
- 6 kereta: `ABG-01` Argo Bromo Anggrek (Eksekutif, Gambir→Pasar Turi, Rp650.000), `TKS-01` Taksaka (Eksekutif, Gambir→Yogyakarta, Rp520.000), `TRG-01` Turangga (Eksekutif, Bandung→Surabaya, Rp480.000), `MLB-01` Malioboro Ekspres (Ekonomi, Yogyakarta→Malang, Rp250.000), `LDY-01` Lodaya (Bisnis, Bandung→Solo, Rp300.000), `JYB-01` Jayabaya (Ekonomi, Pasar Senen→Malang, Rp350.000).
- 2 pemesanan: `JR-20261220-A1B2C3` milik `penumpang` (TKS-01, 2 penumpang, status `menunggu`) dan `JR-20261220-D4E5F6` milik `rina` (ABG-01, 1 penumpang, status `dikonfirmasi`).

---

## 5. Matriks Akses

Legenda: ✓ = diizinkan, - = ditolak (401 bila belum login, 403 bila role tidak berwenang), ◐ = diizinkan dengan batasan.

| Endpoint | Tamu | Penumpang | Petugas | Admin |
| --- | :---: | :---: | :---: | :---: |
| `POST /auth/register` | ✓ | ✓ | ✓ | ✓ |
| `POST /auth/login` | ✓ | ✓ | ✓ | ✓ |
| `GET /auth/me` | - | ✓ | ✓ | ✓ |
| `GET /users` | - | - | - | ✓ |
| `PATCH /users/{id}/role` | - | - | - | ✓ (bukan akun sendiri) |
| `GET /kereta` | ✓ | ✓ | ✓ | ✓ |
| `GET /kereta/{id}` | ✓ | ✓ | ✓ | ✓ |
| `GET /kereta/{id}/cuaca` | ✓ | ✓ | ✓ | ✓ |
| `GET /hari-libur` | ✓ | ✓ | ✓ | ✓ |
| `POST /kereta` | - | - | ✓ | ✓ |
| `PUT /kereta/{id}` | - | - | ✓ | ✓ |
| `DELETE /kereta/{id}` | - | - | - | ✓ |
| `GET /pemesanan` | - | ◐ milik sendiri | ✓ semua | ✓ semua |
| `GET /pemesanan/{id}` | - | ◐ milik sendiri | ✓ | ✓ |
| `POST /pemesanan` | - | ✓ | - | - |
| `PATCH /pemesanan/{id}` | - | ◐ milik sendiri, status `menunggu` (ubah data / batalkan) | ◐ transisi status terbatas | ✓ status target valid |
| `DELETE /pemesanan/{id}` | - | ◐ milik sendiri, status `dibatalkan` | - | ✓ |
| `GET /logs` | - | - | - | ✓ |

Catatan tambahan:
- **Penumpang** yang mencoba membuka pemesanan milik pengguna lain mendapat **403** (`Anda tidak berhak mengakses pemesanan milik pengguna lain.`).
- **Petugas** tidak diizinkan menghapus pemesanan (**403**), dan transisi status yang tidak sah (mis. `dikonfirmasi → menunggu` atau dari `dibatalkan`) mendapat **422**.
- Role selalu dibaca ulang dari database pada setiap request, sehingga perubahan role oleh admin langsung berlaku terhadap token yang sudah ada.
- Di client, menu `Pengguna` dan `Log API` hanya tampil untuk admin; rute `#/pengguna` dan `#/log` dijaga guard role dan menampilkan "Akses ditolak" bila dibuka role lain.

---

## 6. Ringkasan Endpoint (18)

Format respons seragam:
- Sukses: `{ "status": "sukses", "data": ..., "meta"?: { "page", "limit", "total", "total_halaman" } }`
- Gagal: `{ "status": "gagal", "kode": <HTTP status>, "pesan": "...", "errors"?: { "<field>": ["..."] } }`

| # | Method | Path | Akses | Keterangan |
| ---: | --- | --- | --- | --- |
| 1 | POST | `/auth/register` | Publik | Registrasi akun (role selalu `penumpang`). 201 / 409 / 422. |
| 2 | POST | `/auth/login` | Publik | Login username/email + password → JWT. 200 / 401 / 422 / 429. |
| 3 | GET | `/auth/me` | Terautentikasi | Profil dari Bearer token. 200 / 401. |
| 4 | GET | `/users` | Admin | Daftar pengguna: `page`, `limit`, `q`, `role`, `sort`. |
| 5 | PATCH | `/users/{id}/role` | Admin | Ubah role (`admin`/`petugas`/`penumpang`). 200 / 404 / 422. |
| 6 | GET | `/kereta` | Publik | Daftar kereta: `page`, `limit`, `q`, `kelas`, `sort`. |
| 7 | GET | `/kereta/{id}` | Publik | Detail kereta. 200 / 404. |
| 8 | POST | `/kereta` | Admin, Petugas | Tambah kereta. 201 / 409 / 422. |
| 9 | PUT | `/kereta/{id}` | Admin, Petugas | Ubah kereta. 200 / 404 / 409 / 422. |
| 10 | DELETE | `/kereta/{id}` | Admin | Hapus kereta. 200 / 404 / 409. |
| 11 | GET | `/kereta/{id}/cuaca` | Publik | Cuaca kota tujuan (Open-Meteo, cache 30 menit). 200 / 404 / 503. |
| 12 | GET | `/hari-libur` | Publik | Hari libur nasional `?tahun=YYYY` (Nager.Date, cache 24 jam). 200 / 422 / 503. |
| 13 | GET | `/pemesanan` | Terautentikasi | Daftar pemesanan: `page`, `limit`, `status`, `q`, `sort`. Penumpang hanya miliknya. |
| 14 | GET | `/pemesanan/{id}` | Terautentikasi | Detail pemesanan beserta relasi `user` & `kereta`. 200 / 403 / 404. |
| 15 | POST | `/pemesanan` | Penumpang | Buat pemesanan (kapasitas transaksional + `info_hari_libur`). 201 / 409 / 422. |
| 16 | PATCH | `/pemesanan/{id}` | Terautentikasi | Ubah data (penumpang, status `menunggu`) atau status (admin/petugas). 200 / 403 / 404 / 409 / 422. |
| 17 | DELETE | `/pemesanan/{id}` | Terautentikasi | Hapus pemesanan (admin; penumpang hanya miliknya berstatus `dibatalkan`). 200 / 403 / 404 / 409. |
| 18 | GET | `/logs` | Admin | Log API: `page`, `limit`, `status`, `username`, `tipe`, `sort`. |

Detail lengkap parameter, contoh request/response, dan skema ada di `docs/openapi.yaml` atau Swagger UI `/docs/`.

---

## 7. API Pihak Ketiga

Kedua layanan **tidak memerlukan API key** dan **hanya dipanggil dari sisi server** menggunakan cURL (`server/src/Services/HttpClient.php`). Client SPA hanya memanggil API sendiri (`/kereta/{id}/cuaca`, `/hari-libur`). Sebagai opsi, Open-Meteo mendukung `OPEN_METEO_API_KEY`; bila variabel itu diisi di `.env`, server menambahkan parameter `apikey` pada panggilan cuaca. Tanpa key, semuanya tetap berfungsi.

| Layanan | Digunakan untuk | Endpoint upstream | Autentikasi | Lisensi / atribusi | Cache |
| --- | --- | --- | --- | --- | --- |
| **Open-Meteo** | Cuaca terkini kota tujuan kereta | `GET https://api.open-meteo.com/v1/forecast?latitude=…&longitude=…&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m&timezone=Asia/Jakarta` (+ `&apikey=…` bila `OPEN_METEO_API_KEY` diisi) | Keyless; API key opsional | CC BY 4.0 - Open-Meteo | 30 menit (`EXTERNAL_CACHE_TTL`) |
| **Nager.Date** | Hari libur nasional Indonesia | `GET https://date.nager.at/api/v3/PublicHolidays/{tahun}/ID` | Tidak ada (keyless) | Nager.Date (open source) | 24 jam |

Perilaku:
1. Cek tabel `cache_pihak_ketiga`. Bila ada dan belum kedaluwarsa → langsung dikembalikan dengan `diambil_dari: "cache"`; panggilan cache tetap dicatat di log sebagai `pihak_ketiga` dengan keterangan `cache dipakai`.
2. Bila tidak ada/basi → panggil upstream dengan timeout `EXTERNAL_TIMEOUT` (default 5 detik). Respons divalidasi strukturnya sebelum disimpan ke cache dan dikembalikan dengan `diambil_dari: "live"`.
3. Bila upstream gagal (timeout, DNS, HTTP non-2xx, JSON tidak valid):
   - Ada cache lama → kembalikan cache lama dengan `diambil_dari: "cache"` dan `peringatan`.
   - Tidak ada cache → **503** `Layanan cuaca sedang tidak tersedia. Silakan coba beberapa saat lagi.` / `Layanan hari libur sedang tidak tersedia. Silakan coba beberapa saat lagi.`
4. URL dasar dapat diubah lewat `.env` (`OPEN_METEO_BASE_URL`, `NAGER_BASE_URL`) untuk pengujian. `OPEN_METEO_API_KEY` bersifat opsional: bila diisi, nilainya dikirim sebagai query `apikey` ke Open-Meteo; `Logger::thirdParty()` hanya mencatat path URL sehingga API key (dan query string lain) tidak pernah masuk `log_api`.
5. Integrasi ini membutuhkan akses internet dari **server**. Tanpa internet, endpoint mengembalikan 503 (atau cache lama bila pernah tersimpan).

Selain cuaca & hari libur, `POST /pemesanan` memakai Nager.Date secara internal untuk mengisi `info_hari_libur` (tidak menggagalkan pemesanan bila layanan libur tidak tersedia; nilainya `null`).

---

## 8. Logging & Privasi

- Tabel `log_api` mencatat: `waktu` (milidetik), `tipe` (`request` / `pihak_ketiga`), `method`, `path`, `status`, `ip`, `username` (bila diketahui), `durasi_ms`, `keterangan`.
- **Yang tidak pernah dicatat:** password, token/JWT, header `Authorization`, body request/response, dan query string. `path` hanya berisi path URL (tanpa `?query`), dan `Logger::thirdParty()` juga mengambil path upstream tanpa query string.
- `username` diambil dari pengguna terautentikasi (atau dari proses register/login yang sedang berjalan), bukan dari body secara membabi buta.
- `keterangan` hanya berisi ringkasan aman buatan server (mis. `cache dipakai`).
- Log ditulis **setelah** respons dikirim ke client (`fastcgi_finish_request()` di FPM/Apache, atau `flush()` di mode lain) dan kegagalan menulis log tidak pernah mengubah respons ke pengguna.
- Endpoint `GET /logs` hanya untuk admin dan tidak pernah mengembalikan token/secret.
- Untuk panggilan pihak ketiga, `log_api` mencatat status upstream dan durasi; pada cache hit durasi 0.
- Password hanya disimpan sebagai hash bcrypt dan tidak pernah muncul di respons API mana pun.

---

## 9. Swagger, Postman, dan Newman

### Swagger UI & Swagger 2.0 (OAS 2.0)
- Buka `http://localhost:8080/docs/` (perhatikan garis miring di akhir).
- Spesifikasi: `docs/openapi.yaml` - **Swagger 2.0 (`swagger: "2.0"`)**, **12 path / 18 operasi**, `host: localhost:8080`, `basePath: /`, `schemes: [http]`, `consumes`/`produces: application/json`.
  - `definitions`: 13 skema (User, UserRingkas, UserRingkasPlus, Kereta, KeretaInput, KeretaRingkas, Pemesanan, Log, Meta, Error, ValidationError, Cuaca, HariLibur).
  - `securityDefinitions.bearerAuth`: `type: apiKey`, `in: header`, `name: Authorization` (JWT HS256 dikirim sebagai `Bearer <token>`); endpoint publik memakai `security: []`.
  - Request body dikirim sebagai parameter `in: body` dengan `schema`; contoh body/parameter memakai `x-example` (dan `schema.example` untuk body inline).
  - Contoh respons utama berada di `examples["application/json"]`. Karena OAS 2.0 hanya mendukung satu contoh per MIME type, contoh bernama tambahan (mis. beberapa skenario 422) tetap disimpan di ekstensi vendor `x-examples` dan dijelaskan di deskripsi.
  - Properti nullable ditulis sebagai `x-nullable: true` (pengganti `nullable` milik OAS 3).
- Aset Swagger UI disimpan lokal di `docs/swagger-ui/` (Swagger UI 5, mendukung Swagger 2.0) sehingga tidak bergantung pada CDN. Hasil uji render: judul "API Jadwal Kereta", badge **OAS 2.0**, **18 operasi** tampil tanpa error.
- Lint dengan Redocly (opsional):

  ```bash
  npx @redocly/cli lint docs/openapi.yaml
  # Hasil: valid, 0 error, 1 warning yang diketahui:
  #  - info-license (lisensi proyek akademik tidak dicantumkan)
  ```

- Validasi tambahan dengan `@apidevtools/swagger-parser`: **valid Swagger 2.0** (12 path, 13 definitions).

### Postman
- Impor `postman/Jadwal-Kereta.postman_collection.json` ke Postman (format v2.1).
- Koleksi berisi **49 request** dalam 6 folder:
  1. Autentikasi (F1 & F3) - 7 request
  2. Pengguna (F2) - 6 request
  3. Kereta (F4, objek UTS) - 13 request
  4. Pemesanan (F4, resource kedua) - 13 request
  5. Pihak Ketiga (F6) - 5 request
  6. Log API (F5) - 5 request
- Seluruh request memiliki skrip **`pm.test`** (total 60 assertion). Variabel koleksi (`baseUrl`, token per role, id, dsb.) diisi otomatis oleh pre-request/test script.
- Jalankan folder secara berurutan dari atas ke bawah; beberapa request bergantung pada variabel dari request sebelumnya (mis. `{{keretaBaruId}}`, `{{pemesananId}}`).
- Koleksi memakai data seed (`admin`, `petugas`, `penumpang`, `rina`, kereta `TKS-01`) dan membuat data uji unik berbasis waktu (`usernameBaru` budi…, `kodeKeretaBaru` T…), lalu menghapus kereta & pemesanan uji di akhir. Akun `budi…` yang baru dibuat akan bertambah setiap kali koleksi dijalankan.
- Login gagal pada folder Auth memakai akun baru `{{usernameBaru}}` (bukan akun seed) agar rate limit tidak memblokir akun seed saat koleksi dijalankan berulang.

### Newman (CLI)
Dari root proyek, dengan API berjalan di port 8080 dan database dari seed:

```bash
npx --yes newman run postman/Jadwal-Kereta.postman_collection.json \
  --env-var baseUrl=http://127.0.0.1:8080
```

Untuk Docker gunakan `--env-var baseUrl=http://localhost:8080`.

Hasil verifikasi terakhir (dari database yang baru di-seed ulang):

```text
requests     49 executed, 0 failed
test-scripts 49 executed, 0 failed
assertions   60 executed, 0 failed
```

Koleksi juga telah dijalankan dua kali berturut-turut tanpa reset database dan tetap lolos (koleksi tidak bergantung pada pemesanan uji yang sudah dihapus). Folder "Pihak Ketiga" membutuhkan internet dari server.

---

## 10. Keputusan Desain

1. **Tanpa framework/Composer:** front controller sederhana (`server/public/index.php`), autoload PSR-4 manual, router pola `{id}`, dan kelas `Support` kecil (Validator, Response, Request, ApiException). Semua query memakai **PDO prepared statement** (termasuk `LIMIT`/`OFFSET` yang di-bind), dan file PHP memakai `declare(strict_types=1)`.
2. **PDO dengan emulasi prepare dimatikan**, error mode exception, fetch associative. Nama kolom `ORDER BY` tidak bisa di-bind sehingga dipilih dari **whitelist** (`Validator::sort()`), arah hanya `asc`/`desc`.
3. **JWT HS256 ditulis manual** (~100 baris) agar tidak memerlukan library: validasi struktur, `alg` wajib `HS256`, tanda tangan `hash_equals`, `exp`, `iat`, dan `iss`. `JWT_TTL` di-clamp ke 60–3600 detik agar token tidak pernah berlaku lebih dari satu jam meski `.env` salah konfigurasi.
4. **Otorisasi berbasis database:** role tidak dipercaya dari klaim token saja; `Auth` membaca ulang `role` pengguna dari DB. Ini membuat perubahan role oleh admin langsung berlaku untuk token yang sudah terbit.
5. **Rate limit login di tabel `login_attempts`** per (IP, identifier) dengan ambang waktu dihitung di PHP (bukan fungsi waktu SQL), agar konsisten dengan zona waktu aplikasi. Login sukses menghapus riwayat gagal untuk pasangan tersebut.
6. **Kapasitas pemesanan transaksional:** `Database::transaction()` + `SELECT ... FROM kereta WHERE id = ? FOR UPDATE`, lalu `SUM(jumlah_penumpang)` untuk tanggal yang sama dengan status selain `dibatalkan`. Ini mencegah overbooking pada request bersamaan. Saat edit, baris pemesanan sendiri dikecualikan dari perhitungan.
7. **Field turunan ditentukan server:** `user_id`, `total_harga`, `status`, dan `kode_booking` tidak pernah diambil dari body (mencegah mass assignment). `kode_booking` berformat `JR-YYYYMMDD-XXXXXX` acak kriptografis dan unik.
8. **Batasan tanggal & zona waktu:** tanggal divalidasi sebagai tanggal kalender nyata (bukan sekadar regex), rentang hari ini s.d. +90 hari, dengan `APP_TIMEZONE=Asia/Jakarta` (juga `SET time_zone = '+07:00'` pada koneksi MySQL agar `CURRENT_TIMESTAMP` konsisten).
9. **Cache pihak ketiga di database** (`cache_pihak_ketiga`) alih-alih file/session, sehingga tetap bekerja di container tanpa volume tambahan dan bisa dipakai bersama. Strategi *stale-while-error*: cache basi tetap ditampilkan dengan `peringatan` sebelum menyerah dengan 503.
10. **Logger pasca-respons & minimalis:** hanya metadata aman; tidak ada query string, body, header, atau token. Log ditulis setelah respons dikirim.
11. **Hash password bcrypt** (`PASSWORD_BCRYPT`, cost default) dan `password_verify`; tidak ada endpoint yang mengembalikan hash.
12. **Rahasia hanya di `.env`:** `.env` masuk `.gitignore` dan `.dockerignore`; Docker Compose menyuntikkannya saat runtime via `env_file`. `.env.example` hanya berisi placeholder.
13. **Client SPA tanpa build tool:** ES module asli yang dilayani langsung dari `/app/`; hash router kustom agar tidak memerlukan konfigurasi rewrite untuk client. Semua path API absolut (`/auth/login`, `/kereta`) sehingga bekerja dari `/app/`. Tidak ada `innerHTML`, `eval`, atau `localStorage`.
14. **Error konsisten berbahasa Indonesia:** 200/201 untuk sukses, 400 parameter query tidak valid, 401 autentikasi, 403 otorisasi, 404 tidak ditemukan, 405 method tidak diizinkan, 409 konflik (duplikat/kapasitas/status), 422 validasi, 429 rate limit, 503 layanan pihak ketiga tidak tersedia.
15. **`meta.total_halaman = ceil(total / limit)`**; `limit` dibatasi 1..100 (default 10, log default 10; client kereta memakai 6 dan log 20).
16. **Docker:** `php:8.2-apache` dengan `DocumentRoot` di `server/public` sehingga `.env`, `server/src`, dan `database/` tidak terekspos; `/app` dan `/docs` di-alias dari folder proyek. MariaDB 11 dengan healthcheck agar API menunggu database siap.
17. **Desain ulang client (F8):** tampilan diarahkan ke bahasa visual aplikasi pemesanan tiket perjalanan modern (biru `#0076DC`, hero gradien `#007CFF → #D6E8FF`, oranye CTA `#FF6B35`, oranye aktif `#FF6900`, latar `#F5F8FC`, font lokal Plus Jakarta Sans, foto WebP lokal, ikon SVG inline) tanpa menyalin logo, materi promo, atau klaim merek pihak ketiga. Gaya dipecah per peran (`tokens`/`base`/`components`/`pages`) agar mudah dirawat tanpa build tool; navigasi memakai bottom nav di ponsel dan top nav di ≥768px dengan sheet akun sesuai role; interaksi destruktif memakai `<dialog>` native (konfirmasi dan formulir kereta, menjadi bottom sheet di ponsel), tabel admin menjadi kartu berlabel di ponsel, status memakai toast/alert, dan filter daftar kereta disimpan di query string hash agar bisa dibagikan/di-refresh. Semua kontrak API, 9 rute, guard role, dan panel token tetap sama.
18. **API key pihak ketiga opsional:** `OPEN_METEO_API_KEY` hanya menambah parameter `apikey` bila diisi; tidak ada key yang diwajibkan dan tidak ada key yang dikirim ke client. Karena logger hanya menyimpan path URL (tanpa query string), API key tidak pernah masuk `log_api`.
19. **Strip fitur 01–03:** tiga fitur utama (jadwal & pemesanan, cuaca kota tujuan, hari libur nasional) dirender lewat satu komponen `featureStrip()` di `components.js`. Di beranda publik strip tampil di seksi "Cek ini dulu sebelum bepergian" di bawah daftar jadwal, sedangkan di `#/beranda` dipakai varian `wide` tiga kolom.
20. **Anti-cache aset client:** `dev-router.php` dan `docker/apache.conf` (dengan `mod_headers` di `Dockerfile`) mengirim `Cache-Control: no-cache, must-revalidate`, `Pragma: no-cache`, dan `Expires: 0` untuk berkas di `/app`; tautan 4 CSS dan `main.js` di `client/index.html` memakai `?v=20261226`; respons API JSON dikirim dengan `Cache-Control: no-store`. Dengan begitu tab lama tidak terus memakai JS/CSS basi saat pengembangan.

---

## 11. Perubahan dari UTS

- **Objek `/kereta` tetap dipertahankan** sebagai resource utama dengan path dan pola CRUD yang sama, kini dilengkapi:
  - field tambahan untuk kebutuhan fitur lanjutan: `kelas`, `kota_tujuan`, `lat_tujuan`, `lon_tujuan`, `kapasitas` (selain data dasar seperti kode, nama, stasiun, jam, harga);
  - pencarian `q`, filter `kelas`, sort whitelist, dan paginasi dengan `meta` yang konsisten;
  - pembatasan akses berbasis role: publik untuk baca, admin+petugas untuk tambah/ubah, hanya admin untuk hapus;
  - validasi ketat dan pesan error Bahasa Indonesia berstruktur `errors` per field;
  - perlindungan integritas: kereta yang masih memiliki pemesanan tidak bisa dihapus (409).
- **Resource baru `/pemesanan`** yang berelasi foreign key ke `kereta` dan `users`, dengan aturan kepemilikan, kapasitas transaksional, transisi status, dan kode booking otomatis.
- **Autentikasi & otorisasi baru:** registrasi, login JWT (rate limited), `GET /auth/me`, serta role `admin`, `petugas`, `penumpang` di seluruh endpoint (sebelumnya hanya akses publik tanpa login).
- **Manajemen pengguna & role** (`GET /users`, `PATCH /users/{id}/role`) dan **log API** (`GET /logs`, `log_api`) ditambahkan.
- **Integrasi API pihak ketiga** (cuaca Open-Meteo dan hari libur Nager.Date) beserta cache dan penanganan kegagalan 503.
- **Client SPA** 9 halaman dengan panel "Token saya", tampilan cuaca & hari libur di detail kereta, dan alur pemesanan.
- **Dokumentasi & pengujian:** Swagger 2.0 (OAS 2.0) + Swagger UI lokal, koleksi Postman v2.1 + newman, serta Docker Compose untuk menjalankan API + database.
- **Keamanan & kerapian:** `.env` untuk rahasia, bcrypt, prepared statement, `declare(strict_types=1)`, tanpa framework/Composer.

---

## 12. Troubleshooting

| Gejala | Penyebab umum | Solusi |
| --- | --- | --- |
| `docker compose up` gagal: `.env` tidak ditemukan / variabel kosong | Belum menyalin `.env.example` | `cp .env.example .env`, isi `JWT_SECRET` dan variabel DB. |
| API 500 / tidak bisa konek DB di Docker | DB belum sehat atau kredensial di `.env` tidak cocok | `docker compose ps`, `docker compose logs db`; pastikan `DB_*` di `.env` sama dengan yang dipakai container `db`; tunggu status `healthy`. |
| Perubahan `database/*.sql` tidak masuk | Skrip init hanya jalan saat volume kosong | `docker compose down -v && docker compose up -d --build` (menghapus data). Atau impor manual ke container `db`. |
| Port 8080 atau 3307 sudah dipakai | Bentrok dengan aplikasi lain | Ubah pemetaan di `docker-compose.yml` (mis. `"8081:80"`, `"3308:3306"`) dan sesuaikan `baseUrl`. |
| `GET /kereta/{id}/cuaca` atau `/hari-libur` → 503 | Server tidak dapat mengakses internet / API pihak ketiga timeout | Pastikan koneksi internet server tersedia; coba lagi beberapa saat; periksa `GET /logs?tipe=pihak_ketiga` (admin) untuk status upstream. Jika sebelumnya pernah sukses, cache lama akan ditampilkan. |
| Login → 429 | Terlalu banyak percobaan gagal untuk IP + akun tersebut | Tunggu sesuai pesan/`Retry-After` (default 15 menit), atau gunakan akun lain. Untuk pengujian, reset DB atau hapus baris terkait di `login_attempts`. |
| `php -S` menampilkan 404 untuk `/app/` atau `/docs/` | Menjalankan `server/public` langsung atau lupa `dev-router.php` | Jalankan dari root proyek: `php -S 127.0.0.1:8080 dev-router.php`. |
| Client tampil tetapi semua request API gagal | API tidak berjalan di origin yang sama / port berbeda | Buka client melalui origin yang sama dengan API (`http://localhost:8080/app/` pada Docker, `http://127.0.0.1:8080/app/` pada manual). Client memakai path relatif absolut `/...`. |
| Swagger UI kosong | Membuka `/docs` tanpa garis miring atau server belum berjalan | Buka `http://localhost:8080/docs/`; pastikan `docs/swagger-ui/` ikut tersalin. |
| `php -S` error saat upload/start: ekstensi hilang | `pdo_mysql`/`curl` belum aktif | Aktifkan `extension=pdo_mysql` dan `extension=curl` di `php.ini`, lalu restart. |
| Client menampilkan "Sesi Anda telah berakhir…" padahal baru login | `JWT_SECRET` berubah / token kedaluwarsa / jam server tidak sinkron | Login ulang; pastikan `JWT_SECRET` konsisten dan jam sistem benar. |
| `phpMyAdmin`/Laragon tidak menemukan database | `01-schema.sql` belum diimpor | Impor `database/01-schema.sql` lalu `database/02-seed.sql` berurutan. |
| `npx newman` gagal di folder Pihak Ketiga | Tidak ada internet dari server atau DB belum di-seed | Pastikan data seed ada dan server dapat mengakses Open-Meteo/Nager.Date. |
| Pesan error tidak muncul di field saat 422 | Field tidak ada di respons `errors` | Periksa nama field di request; pesan utama tetap tampil di alert atas formulir. |

---

## 13. Checklist

**Backend & keamanan**
- [x] PHP 8.2-compatible, `declare(strict_types=1)` di semua file PHP, tanpa framework/Composer.
- [x] Semua query memakai PDO prepared statement; `ORDER BY` dari whitelist.
- [x] `.env` tidak diikutkan (`.gitignore`, `.dockerignore`); hanya `.env.example`.
- [x] Password bcrypt; tidak pernah muncul di respons/log.
- [x] JWT HS256 + `JWT_TTL` 60–3600 detik; 401 untuk token hilang/rusak/kedaluwarsa.
- [x] Rate limit login 429 + `Retry-After`.
- [x] 18 endpoint sesuai kontrak, status 200/201/400/401/403/404/405/409/422/429/503, pesan Bahasa Indonesia.
- [x] `php -l` bersih untuk seluruh file PHP.
- [x] Uji otomatis backend (skrip uji terpisah) lulus 334 asersi, 0 gagal; timeout pihak ketiga terverifikasi → 503 dan tercatat di log.
- [x] `GET /kereta/{id}/cuaca` & `GET /hari-libur`: live → cache → stale cache → 503.
- [x] `OPEN_METEO_API_KEY` opsional: kosong → tanpa `apikey`; diisi → `?apikey=...` (diuji lewat refleksi `buildUrl`), dan `Logger::thirdParty()` tetap hanya mencatat path URL sehingga key tidak masuk `log_api`. Tanpa key, `/kereta/{id}/cuaca` dan `/hari-libur` tetap 200 (live/cache).

**Database & Docker**
- [x] Skema: `users`, `kereta`, `pemesanan` (FK + index), `log_api`, `login_attempts`, `cache_pihak_ketiga`.
- [x] Seed: 4 akun uji, 6 kereta, 2 pemesanan.
- [x] `Dockerfile` (`php:8.2-apache`, `pdo_mysql`, `mod_rewrite`) dan `docker-compose.yml` (`mariadb:11`, healthcheck, volume, init SQL) ditulis.
- [ ] `docker compose up -d --build` belum dijalankan.

**Client SPA**
- [x] 9 halaman hash router + guard auth/role + redirect 401 ke login.
- [x] Token di `sessionStorage` (`jk_token`), header `Authorization: Bearer`, tanpa `localStorage`.
- [x] Panel "Token saya" (token mentah, salin, payload, masa berlaku).
- [x] Teks "Jadwal Kereta - Muhammad Najiyullah (22670124)" dipertahankan pada judul dokumen, header (judul + subjudul/aria-label), dan footer.
- [x] Detail kereta memuat cuaca + hari libur tahun berjalan.
- [x] Strip fitur 01–03 tampil di seksi "Cek ini dulu sebelum bepergian" pada beranda publik dan sebagai tiga kolom (`feature-strip--wide`) di beranda pengguna; teks lengkap sesuai fitur aplikasi.
- [x] Header anti-cache `/app` (`Cache-Control: no-cache, must-revalidate`, `Pragma`, `Expires`) + `?v=20261226` pada 4 CSS dan `main.js`; respons API memakai `Cache-Control: no-store`.
- [x] Tombol "Pesan" dari beranda/daftar/detail memilih kereta dan mengarahkan ke pemesanan/login.
- [x] Error 422 per field, `textContent` (tanpa `innerHTML`), mobile-first, tanpa aset CDN/hotlink; font Plus Jakarta Sans, dua foto WebP, favicon, dan dekor hero semuanya lokal (kredit di `client/assets/CREDITS.md`).
- [x] Semua file JS lolos `node --check` (mode module); `/app/`, keempat CSS, dan JS merespons 200; `client/css/style.css` lama sudah dihapus dan tidak dirujuk lagi.
- [x] Uji browser nyata (Chromium headless via Playwright, 25–26 Desember 2026):
  - **43 pemeriksaan fungsional lulus, 0 gagal** lintas role: chip & form pencarian beranda (`q`, `kelas`, `sort`), empty state, tamu klik "Pesan" → login → lanjut pemesanan, ringkasan total, buat → ubah → batalkan → hapus pemesanan, panel token + salin, keluar menghapus token `sessionStorage`, registrasi akun baru + validasi 422, petugas konfirmasi/batalkan pemesanan, CRUD kereta (tambah/ubah, dialog Escape), filter kelas + urutan harga, admin ubah role (dengan dialog konfirmasi) lalu kembalikan, hapus kereta & pemesanan, filter log + validasi status 3 digit + paginasi, guard tamu → login dan guard role 403. Satu 422 pada uji registrasi kosong memang disengaja.
  - **Audit semua halaman (guest, penumpang, petugas, admin)** pada 390px dan 1280px (320px untuk halaman tamu): tidak ada overflow horizontal, tidak ada error console tak terduga, dialog/sheet dapat ditutup dengan Escape, label kartu tabel mobile (`td[data-label]` + `::before`) terender.
  - **Sweep responsif 9 viewport** (320×568, 360×740, 414×896, 768×1024, 820×1180, 1024×768, 1440×900, 1920×1080, lanskap 844×390): tidak ada overflow halaman, footer berakhir di atas bottom nav, CTA beranda terlihat di atas lipatan dan tidak tertutup bottom nav, dialog kereta muat di viewport, serta 5 tab stop pertama selalu menampilkan fokus terlihat.
  - **Pemeriksaan tambahan:** tidak ada request eksternal di beranda, font lokal benar-benar termuat (`document.fonts.check`), semua gambar termuat, favicon dan `/docs/` merespons 200, teks footer dipertahankan, detail kereta memuat cuaca Open-Meteo + hari libur Nager.Date dari cache, menu akun sesuai role (tamu/penumpang/petugas/admin) dan tidak membocorkan menu role lain, status aktif bottom nav benar di tiap rute dan pulih setelah sheet ditutup, serta navigasi melalui sheet menutup sheet dan memperbarui bottom nav.
  - **Identitas & aset:** logo aplikasi berupa ikon kereta SVG buatan sendiri; tidak ada logo, gambar promo, atau klaim merek pihak ketiga yang disalin.

**Dokumentasi & pengujian**
- [x] `docs/openapi.yaml` Swagger 2.0 (OAS 2.0), 12 path / 18 operasi; Redocly lint 0 error (1 warning `info-license` diketahui); `swagger-parser` menyatakan valid.
- [x] Swagger UI lokal di `/docs/` (aset `docs/swagger-ui/`), `/docs/openapi.yaml` 200; uji render menampilkan badge OAS 2.0 dan 18 operasi tanpa error.
- [x] Koleksi Postman v2.1: 49 request, 6 folder, semua dengan `pm.test`.
- [x] Newman dari DB fresh: **49 request, 60 assertion, 0 gagal**; run kedua tanpa reset DB juga lolos.
- [x] README 13 bagian (fitur, struktur, cara jalan, akun uji, matriks akses, endpoint, API pihak ketiga, logging & privasi, Swagger/Postman/newman, keputusan desain, perubahan dari UTS, troubleshooting, checklist).
- [x] Proyek disalin tanpa `.env` ke folder bersih, `.env` dibuat dari `.env.example`, dijalankan di port lain: `/app/`, `/docs/`, `/docs/openapi.yaml`, dan API merespons 200; newman tetap **49 request, 60 assertion, 0 gagal**.
- [ ] Jalankan `docker compose up -d --build` lalu `npx newman run postman/Jadwal-Kereta.postman_collection.json --env-var baseUrl=http://localhost:8080`.
