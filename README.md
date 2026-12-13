# Obrolan: Aplikasi Chat Terdistribusi (Kelompok 4)

Tugas Sistem Terdistribusi. Aplikasi chat web dengan tiga aktor:

1. **Server database**: satu database bersama, tempat semua akun dan pesan disimpan, sekaligus acuan waktu.
2. **Server backup**: PC terpisah yang menyimpan cadangan chat. Backup bersifat **per user**: kalau Salsa meminta backup, yang disimpan hanya percakapan Salsa.
3. **Pengguna (yang chattingan)**: tiap orang menjalankan server aplikasi Next.js di laptopnya sendiri dan membukanya di browser.

## Arsitektur

```
 Laptop pengguna (Salsa)                 Server database
 ┌──────────────────────────┐            ┌──────────────────┐
 │ Browser ──► Next.js      │──SQL/TLS──►│ TiDB Cloud /     │
 │            (app/api/*)   │            │ MariaDB LAN      │
 └──────────┬───────────────┘            └──────────────────┘
            │ "Minta backup": hanya chat Salsa (JSON, HTTP + token)
            ▼
 PC backup: backup-receiver ──► D:\Backup-Chat\7-salsa\backup_....json
```

Laptop pengguna lain bentuknya sama dan memakai database serta PC backup yang sama.

## Peran dan konfigurasi

Semua laptop memakai **satu file `.env.local`** dengan format yang sama ([.env.example](.env.example)). File itu dibagi per section. Di setiap section, aktifkan (hapus `#`) **satu pilihan** sesuai peran laptopmu. Satu laptop boleh memegang lebih dari satu peran.

| Peran laptop | Yang dijalankan | Section yang diaktifkan |
|---|---|---|
| Pengguna saja | `npm run dev` | 1B (atau 1C untuk TiDB) + 2A |
| Pengguna + server database | `npm run dev` + MariaDB | **1A** + 2A |
| Pengguna + PC backup | `npm run dev` + `node backup-receiver/server.mjs` | 1B + **2B** + **section 3** |

`BACKUP_TOKEN` selalu aktif dan harus sama persis di semua laptop.

Urutan menyiapkan: server database dulu, lalu server backup, lalu laptop pengguna. Setelah itu jalankan `npm run cek` di laptop pengguna.

Langkah demi langkah per anggota (Linux dan Windows), urutan saat demo, dan solusi error ada di **[PANDUAN.md](PANDUAN.md)**. Perintah firewall, IP, dan izin admin yang lebih rinci ada di **[SETUP.md](SETUP.md)**.

### 1. Server database

**Pilihan A: TiDB Cloud (utama)**

1. Buat cluster, lalu jalankan [database/schema.sql](database/schema.sql) di SQL Editor TiDB.
2. Batasi IP Access List ke IP jaringan demo. Jangan buka untuk semua IP.
3. Bagikan nilai `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, dan `DB_NAME` dari halaman *Connect* ke anggota kelompok lewat jalur pribadi, jangan lewat GitHub.

**Pilihan B: MariaDB/MySQL di satu laptop, satu Wi-Fi**

1. Jalankan skema: `mariadb -u root -p < database/schema.sql`
2. Buat user khusus aplikasi: edit awalan IP dan password di [database/lan-user.sql](database/lan-user.sql), lalu `mariadb -u root -p < database/lan-user.sql`
3. Di konfigurasi MariaDB (`my.ini` atau `my.cnf`), set `bind-address=0.0.0.0`, lalu restart MariaDB.
4. Izinkan port 3306 di firewall untuk jaringan **Private** saja.
5. Laptop ini mengaktifkan section **1A**. Laptop lain mengaktifkan **1B** dan mengisi `DB_HOST` dengan IP laptop ini.

### 2. Server backup (PC backup)

Di `.env.local`, aktifkan section **2B** dan **section 3** (port dan folder penyimpanan), lalu jalankan:

```bash
node backup-receiver/server.mjs
```

- Server backup membaca `BACKUP_TOKEN`, `BACKUP_RECEIVER_PORT`, dan `BACKUP_STORAGE_PATH` dari `.env.local` yang sama.
- Hanya butuh Node.js 22 atau lebih baru.
- Izinkan port `BACKUP_RECEIVER_PORT` (default 4000) di firewall untuk jaringan Private.
- Cek dari laptop lain: buka `http://IP-PC-BACKUP:4000/health`, hasilnya harus `{"success":true}`.
- Setiap backup yang masuk tercatat di terminal, misalnya `Tersimpan: 7-salsa/backup_....json`. Saat ada yang menekan Pulihkan, tercatat `Dikirim untuk pemulihan: ...`.

### 3. Laptop pengguna

```bash
npm install
cp .env.example .env.local   # aktifkan section sesuai peran, isi IP/password/token
npm run cek                  # semua harus ✔
npm run dev
```

Buka http://localhost:3000. Cek koneksi database di http://localhost:3000/api/health (harus `"success": true`). Setiap kali `.env.local` diubah, jalankan ulang `npm run dev`.

## Backup per user

Saat tombol **Minta backup** ditekan:

1. Server aplikasi memeriksa sesi login untuk tahu siapa yang meminta.
2. Server mengambil dari database **hanya** pesan yang dikirim atau diterima user itu. Pesan yang sudah dihapus tidak ikut.
3. Hasilnya dikirim sebagai JSON ke PC backup lewat HTTP dengan token. Tidak ada salinan yang tertinggal di laptop pengguna.
4. PC backup menyimpannya di folder milik user itu (`<id>-<username>/`). Backup lama tidak pernah tertimpa.
5. Sidebar menampilkan hasilnya, misalnya `Berhasil · 10 Des, 14:03 WIB · 42 pesan`, atau alasan kalau gagal.

Yang **tidak** ikut dibackup: data user lain, email, password, dan sesi login.

Contoh isi file:

```json
{
  "format": "obrolan-chat-backup/v1",
  "createdAt": "2026-12-10T07:03:12.345Z",
  "owner": { "id": 7, "username": "salsa" },
  "messageCount": 2,
  "conversations": [
    {
      "with": "budi",
      "messages": [
        { "id": 31, "from": "salsa", "body": "halo", "sentAt": "2026-12-10T06:58:01.120Z" },
        { "id": 32, "from": "budi", "body": "hai", "sentAt": "2026-12-10T06:58:09.442Z" }
      ]
    }
  ]
}
```

`createdAt` dan `sentAt` memakai jam server database (UTC), bukan jam laptop.

## Pemulihan pesan

Tombol **Pulihkan** mengambil backup **terbaru** milik user yang login dari PC backup, lalu mengembalikannya ke database:

| Keadaan pesan di database | Hasil |
| --- | --- |
| Hilang (misal database rusak atau dikosongkan) | Dimasukkan lagi dengan waktu kirim aslinya |
| Dihapus oleh user ini sendiri | Dimunculkan lagi |
| Dihapus oleh lawan chat | Tetap terhapus (keputusan lawan chat dihargai) |
| Masih ada | Tidak diubah |

- Pesan dicocokkan lewat id dan isinya (pengirim, penerima, isi, waktu kirim). Jadi restore aman ditekan berkali-kali tanpa menggandakan pesan. Kalau id lamanya sudah dipakai pesan lain, pesan lama masuk dengan id baru.
- PC backup hanya mengirim isi folder user itu (`GET /latest` dengan token), dan server aplikasi menolak file yang `owner.id`-nya bukan user yang login.
- Semua perubahan dijalankan dalam satu transaksi: kalau satu gagal, tidak ada yang berubah.
- Sidebar menampilkan misalnya `Dipulihkan · 3 pesan dari backup 10 Des, 14:03 WIB · 1 dilewati`.
- Tampilan user yang memulihkan langsung diperbarui. Lawan chat perlu memuat ulang halaman untuk melihat pesan yang dipulihkan, karena waktu kirimnya lama sehingga tidak tertangkap polling.

## Sinkronisasi waktu (algoritma Cristian)

- Waktu pesan dibuat oleh database saat pesan disimpan (`created_at`), jadi urutan chat sama untuk semua user walaupun jam laptop berbeda.
- Jam "Jam server" di header memakai `getSyncedNow()` di `lib/time.ts`. Aplikasi memanggil `/api/health` tiap 30 detik, mencatat waktu database dan lama pulang-pergi, lalu menghitung offset: `waktu server ≈ Ts + RTT/2`.
- Penyimpanan dalam UTC, tampilan dalam WIB.

Demo: matikan sinkronisasi otomatis jam laptop, majukan jam beberapa menit, lalu muat ulang halaman. Jam server di header tetap benar, dan jam pesan sama di semua laptop.

## Struktur

```
app/              halaman (login, register, chat) dan route API
components/       AuthForm, ChatApp
hooks/            useAuth
lib/              api.ts (fetch ke /api/*), db.ts, session.ts (cek login),
                  backup.ts (susun, kirim & ambil backup per user),
                  restore.ts (pemulihan dari backup), time.ts (Cristian)
database/         schema.sql, lan-user.sql, migrations/
backup-receiver/  server backup untuk PC backup
scripts/          check-setup.mjs (npm run cek)
```

Panduan tampilan ada di `DESIGN.md`, kebutuhan produk di `PRD.md`.
