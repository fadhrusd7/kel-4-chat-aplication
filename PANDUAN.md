# Panduan menjalankan Obrolan (Linux & Windows)

Panduan langkah demi langkah untuk Kelompok 4. Cari bagian sesuai peranmu, lalu ikuti dari atas ke bawah.

| Siapa | OS | Peran | Bagian |
|---|---|---|---|
| Fadhil | Linux (Arch) | **Server database** + pengguna | [A](#a-fadhil-linux-server-database--pengguna) |
| Satu teman (punya akses admin) | Windows | **PC backup** + pengguna | [B](#b-teman-pc-backup-windows) |
| Teman lainnya | Windows | Pengguna | [C](#c-teman-pengguna-windows) |

Password database (`DB_PASSWORD`) dan token backup (`BACKUP_TOKEN`) **tidak ditulis di sini**. Minta ke Fadhil lewat chat pribadi. Nilainya harus sama persis di semua laptop.

---

## 0. Persiapan sekali saja (semua orang)

### Windows

1. Pasang **Node.js 22 LTS** dari https://nodejs.org (pilih *LTS*, klik Next sampai selesai).
2. Pasang **Git** dari https://git-scm.com/download/win (semua pilihan biarkan default).
3. Buka **PowerShell** (bukan Command Prompt), lalu cek:
   ```powershell
   node -v      # harus v20 atau lebih baru
   git --version
   ```
4. Kalau nanti `npm` ditolak dengan pesan *running scripts is disabled on this system*, jalankan sekali:
   ```powershell
   Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
   ```

### Linux (Arch)

```bash
sudo pacman -S nodejs npm git mariadb
node -v      # harus v20 atau lebih baru
```

### Ambil kode proyek

Belum pernah clone:

```bash
git clone https://github.com/fadhrusd7/kel-4-chat-aplication.git
cd kel-4-chat-aplication
npm install
```

Sudah pernah clone, tinggal ambil versi terbaru:

```bash
cd kel-4-chat-aplication
git pull
npm install
```

> **PC backup wajib `git pull`** versi terbaru, karena fitur **Pulihkan** butuh `backup-receiver/server.mjs` yang baru. Kalau server backup sedang jalan, matikan (Ctrl+C) lalu jalankan ulang.

---

## A. Fadhil (Linux): server database + pengguna

### A1. Setup database (sekali saja, sudah pernah dilakukan)

Lewati kalau database `chat` dan user `chat` sudah ada.

```bash
sudo mariadb-install-db --user=mysql --basedir=/usr --datadir=/var/lib/mysql   # hanya kalau MariaDB baru dipasang
sudo systemctl enable --now mariadb
sudo mariadb < database/schema.sql
read -rs PW && sed "s/ganti-dengan-password-kuat/$PW/" database/lan-user.sql | sudo mariadb
```

Supaya laptop lain bisa masuk, di `/etc/my.cnf.d/server.cnf` bagian `[mysqld]` harus ada `bind-address = 0.0.0.0`. Setelah diubah, jalankan `sudo systemctl restart mariadb`.

### A2. Isi `.env.local` (sekali saja)

```bash
cp .env.example .env.local
nano .env.local
```

Aktifkan **1A** (database di laptop sendiri) dan **2A** (PC backup di laptop teman). Pilihan lain diberi `#`:

```env
DB_HOST=localhost
DB_PORT=3306
DB_USER=chat
DB_PASSWORD=<password database>
DB_NAME=chat

BACKUP_RECEIVER_URL=http://<IP PC backup>:4000/upload
BACKUP_TOKEN=<token kelompok>
```

### A3. Setiap kali demo

```bash
sudo systemctl start mariadb
ip -4 -br addr                 # catat IP di baris wlan0/wlp..., kirim ke grup
sudo ufw allow 3306/tcp        # atau sementara: sudo ufw disable
npm run dev
```

Lalu buka http://localhost:3000. Setelah IP PC backup dikirim teman, isi `BACKUP_RECEIVER_URL`, jalankan ulang `npm run dev` (Ctrl+C lalu `npm run dev` lagi), dan cek dengan `npm run cek`.

Kalau tadi memakai `sudo ufw disable`, nyalakan lagi setelah demo: `sudo ufw enable`.

---

## B. Teman PC backup (Windows)

Laptop ini menjalankan **dua program**: server backup dan aplikasi chat.

### B1. Isi `.env.local` (sekali saja)

```powershell
Copy-Item .env.example .env.local
notepad .env.local
```

Aktifkan **1B** (database di laptop Fadhil), **2B** (PC backup laptop sendiri), dan **section 3**:

```env
DB_HOST=<IP laptop Fadhil>
DB_PORT=3306
DB_USER=chat
DB_PASSWORD=<password database>
DB_NAME=chat
DB_SSL=false

BACKUP_RECEIVER_URL=http://localhost:4000/upload
BACKUP_TOKEN=<token kelompok>

BACKUP_RECEIVER_PORT=4000
BACKUP_STORAGE_PATH=D:\Backup-Chat
```

Kalau tidak ada drive D, pakai `C:\Backup-Chat`. Folder dibuat otomatis.

### B2. Buka port 4000 (sekali saja, butuh admin)

Klik kanan **PowerShell** → **Run as Administrator**, lalu:

```powershell
New-NetFirewallRule -DisplayName "Obrolan backup" -Direction Inbound -Protocol TCP -LocalPort 4000 -Action Allow -Profile Private
```

### B3. Setiap kali demo

1. Sambungkan ke hotspot, lalu ubah jaringannya jadi **Private**: Settings → Network & internet → Wi-Fi → (nama hotspot) → Network profile type → **Private network**.
2. Lihat IP dengan `ipconfig` (baris *IPv4 Address* di bagian Wi-Fi), lalu kirim ke grup.
3. **PowerShell pertama**, jalankan server backup dan biarkan terbuka:
   ```powershell
   node backup-receiver/server.mjs
   ```
   Kalau muncul jendela *Windows Defender Firewall*, centang **Private networks** lalu klik **Allow**.
4. **PowerShell kedua**, jalankan aplikasi chat:
   ```powershell
   npm run cek
   npm run dev
   ```
5. Buka http://localhost:3000.

Setiap ada yang menekan **Minta backup**, di PowerShell pertama muncul `Tersimpan: 1-fadhil/backup_....json`. Setiap ada yang menekan **Pulihkan**, muncul `Dikirim untuk pemulihan: ...`. Folder per user ada di `D:\Backup-Chat`.

---

## C. Teman pengguna (Windows)

### C1. Isi `.env.local` (sekali saja)

```powershell
Copy-Item .env.example .env.local
notepad .env.local
```

Aktifkan **1B** dan **2A**:

```env
DB_HOST=<IP laptop Fadhil>
DB_PORT=3306
DB_USER=chat
DB_PASSWORD=<password database>
DB_NAME=chat
DB_SSL=false

BACKUP_RECEIVER_URL=http://<IP PC backup>:4000/upload
BACKUP_TOKEN=<token kelompok>
```

Laptop pengguna **tidak perlu** buka port dan **tidak perlu** admin.

### C2. Setiap kali demo

1. Sambungkan ke hotspot yang sama.
2. Isi IP terbaru dari grup ke `DB_HOST` dan `BACKUP_RECEIVER_URL` di `.env.local`.
3. Jalankan:
   ```powershell
   npm run cek       # harus ✔ semua
   npm run dev
   ```
4. Buka http://localhost:3000, daftar akun (sekali saja), lalu masuk.

---

## Urutan menyalakan saat demo

1. **Satu HP** menyalakan hotspot. Semua laptop tersambung ke hotspot itu dan hotspot jangan dimatikan sampai selesai.
2. **Fadhil**: nyalakan MariaDB, kirim IP ke grup.
3. **PC backup**: jalankan `node backup-receiver/server.mjs`, kirim IP ke grup.
4. **Semua**: perbarui IP di `.env.local`, jalankan `npm run cek` sampai ✔ semua, lalu `npm run dev`.

IP bisa berubah setiap hotspot dimatikan-nyalakan. Kalau tiba-tiba error, cek IP dulu.

## Skenario demo ke dosen

1. **Chat**: dua orang saling kirim pesan. Pesan muncul sendiri di laptop lawan tanpa reload (±2,5 detik).
2. **Jam server**: tunjukkan "Jam server" di kanan atas. Semua laptop menampilkan jam yang sama dari server database (algoritma Cristian).
3. **Hapus**: hapus satu pesanmu sendiri. Di laptop lawan berubah jadi "Pesan ini telah dihapus."
4. **Minta backup**: tekan tombolnya. Sidebar menampilkan `Berhasil · … · N pesan`. Tunjukkan file baru di folder PC backup: isinya cuma chat milik orang itu.
5. **Pulihkan**: hapus satu pesanmu, tekan **Pulihkan**, pilih OK. Pesan kembali dan sidebar menampilkan `Dipulihkan · 1 pesan dari backup …`. Lawan chat perlu reload halaman untuk melihatnya.
6. **Database**: Fadhil menunjukkan tabel `messages` di DBeaver atau `mariadb`. Pesan yang dipulihkan punya `deleted_at` = NULL lagi.

Pulihkan memakai backup **terakhir**. Jadi tekan **Minta backup** dulu sebelum menghapus pesan yang mau dipulihkan.

## Kalau error

| Muncul | Artinya | Yang dicoba |
|---|---|---|
| `ETIMEDOUT` di `npm run cek` | Laptop tujuan tidak menjawab | IP salah atau berubah, beda hotspot, atau firewall laptop tujuan. Di Windows cek jaringan sudah **Private**. |
| `ECONNREFUSED` | Laptop tujuan terjangkau, tapi programnya belum jalan | Fadhil: `sudo systemctl start mariadb`. PC backup: jalankan `node backup-receiver/server.mjs`. |
| `ER_ACCESS_DENIED_ERROR` | Password database salah | Samakan `DB_PASSWORD` dengan punya Fadhil. |
| `Token salah` / 401 | `BACKUP_TOKEN` beda | Samakan `BACKUP_TOKEN` di semua laptop. |
| `Server backup belum diatur` | `.env.local` belum terbaca | Isi `BACKUP_RECEIVER_URL` dan `BACKUP_TOKEN`, lalu jalankan ulang `npm run dev`. |
| `Server backup tidak bisa dihubungi` | PC backup mati atau IP berubah | Cek PowerShell pertama di PC backup masih jalan, lalu cek IP. Chat tetap bisa jalan. |
| `Belum ada backup. Tekan "Minta backup" dulu.` | Akun ini belum pernah backup | Tekan **Minta backup** dulu. |
| Pulihkan gagal di semua akun | Server backup versi lama | PC backup: `git pull`, lalu jalankan ulang `node backup-receiver/server.mjs`. |
| `running scripts is disabled` | Aturan PowerShell | `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` |
| `Port 3000 is in use, using available port 3001` | `npm run dev` masih jalan di jendela lain | Buka http://localhost:3001, atau tutup jendela lama lalu jalankan ulang. |
| Setelah ubah `.env.local` tidak ada efek | Next.js membaca env saat mulai | Ctrl+C, lalu `npm run dev` lagi. |

Detail firewall, Wi-Fi kampus, dan demo jarak jauh lewat Tailscale ada di [SETUP.md](SETUP.md).

## Setelah demo

- Semua: Ctrl+C di setiap PowerShell/terminal.
- Fadhil: `sudo ufw enable` kalau tadi dimatikan, dan `sudo systemctl stop mariadb` kalau mau.
- Jangan commit `.env.local` (berisi password). File ini sudah diabaikan oleh git.
