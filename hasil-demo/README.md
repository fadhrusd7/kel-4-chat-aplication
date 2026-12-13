# Hasil demo: Obrolan (Kelompok 4)

Diambil otomatis pada 13 Desember 2026, sekitar 16:11–16:13 WIB.
Anggota: fadhil, jejestud (Jelita), nessa, faiha, syifa.

## Cara pengujian

Semua peran dijalankan di **satu laptop (Linux)** sebagai proses terpisah. Proses-proses itu saling berkomunikasi lewat jaringan (TCP/HTTP), sama seperti saat dijalankan di laptop yang berbeda.

| Peran | Proses | Alamat |
|---|---|---|
| Server database | MariaDB | localhost:3306 |
| Server backup | `node backup-receiver/server.mjs` | localhost:4000 |
| Server aplikasi fadhil | Next.js (`npm run dev`) | localhost:3000 |
| Server aplikasi jejestud | Next.js (`next start`) | localhost:3001 |
| Server aplikasi nessa | Next.js (`next start`) | localhost:3002 |
| Server aplikasi faiha | Next.js (`next start`) | localhost:3003 |
| Server aplikasi syifa | Next.js (`next start`) | localhost:3004 |

- Setiap orang memakai sesi browser terpisah (Chrome headless), dan pesan diketik lewat antarmuka aplikasi.
- Akun nessa dan faiha didaftarkan lewat halaman Daftar.
- Akun fadhil, jejestud, dan syifa sudah ada sebelumnya. Untuk ketiganya, login memakai sesi sementara yang langsung dihapus setelah pengujian. Password mereka tidak diubah.

## Daftar screenshot

| File | Isi |
|---|---|
| 01-terminal-npm-run-cek.png | Cek konfigurasi: database dan server backup terhubung, token cocok |
| 02-fadhil-chat-dan-backup.png | fadhil chat dengan syifa dan menekan "Minta backup": Berhasil, 12 pesan |
| 03-jejestud-chat.png | jejestud chat dengan fadhil |
| 04-nessa-chat-dan-backup.png | nessa chat dengan faiha dan menekan "Minta backup": Berhasil, 4 pesan |
| 05-faiha-chat.png | faiha chat dengan nessa |
| 06-syifa-chat.png | syifa chat dengan fadhil |
| 07-terminal-log-server-aplikasi-fadhil.png | Log request server aplikasi fadhil (kirim pesan, backup, polling) |
| 08-terminal-server-backup.png | Log server backup: file backup nessa dan fadhil diterima |
| 09-terminal-folder-backup-per-user.png | Folder backup per user dan isi backup nessa: hanya chat nessa |
| 10-terminal-db-jam-server.png | Jam server database, acuan waktu semua laptop |
| 11-terminal-db-pesan-kelompok.png | Tabel messages: semua pesan hari ini, dengan waktu dari server database |
| 12-terminal-db-users.png | Tabel users: password tersimpan sebagai hash bcrypt |
| 13-terminal-db-isi-backup-nessa.png | Chat milik nessa langsung dari database, sama dengan file backup |
| 14-fadhil-hapus-pesan.png | fadhil menghapus pesannya ke syifa: "Pesan ini telah dihapus." |
| 15-fadhil-pulihkan-berhasil.png | fadhil menekan "Pulihkan": pesan kembali, "Dipulihkan · 1 pesan dari backup 13 Des, 16:12 WIB" |
| 16-terminal-server-backup-pemulihan.png | Log server backup: mengirim backup terbaru fadhil untuk pemulihan |
| 17-terminal-db-hapus-dan-pulihkan.png | Pesan id 47 di database: sebelum dihapus, setelah dihapus, dan setelah dipulihkan |

Screenshot 01 dan 07–13 adalah output terminal asli yang ditampilkan ulang sebagai gambar. Query database (10–13, 17) dijalankan dengan klien `mariadb`.

Screenshot 02–06 diambil sebelum tombol "Pulihkan" ada. Screenshot 14–17 (fitur pemulihan) diambil pukul 22:46 WIB memakai backup fadhil yang sama (16:12 WIB). Pesan yang dihapus sudah dipulihkan, jadi isi database kembali seperti semula.

## Belum tercakup

- **Sinkronisasi waktu (algoritma Cristian) dengan jam laptop yang dimajukan.** Ini tidak bisa diuji di satu laptop, karena server database memakai jam yang sama. Perlu dua mesin, atau database TiDB Cloud.

## Akun baru

- nessa / faiha, password: `vCrFqw_RGU0p`
