# Panduan setup per laptop (Windows dan Linux)

## Siapa butuh izin admin?

Hanya laptop yang **menerima koneksi dari laptop lain** yang perlu membuka port di firewall, dan untuk itu butuh izin admin.

| Peran | Perlu buka port? | Perlu admin? |
|---|---|---|
| Pengguna (`npm run dev`) | Tidak. Browser membuka `localhost:3000` di laptop sendiri | **Tidak** |
| Server backup | Ya, port 4000 | Ya |
| Server database (mode LAN) | Ya, port 3306 | Ya |
| Server database (TiDB Cloud) | Tidak, karena koneksinya keluar ke internet | Tidak |

Jadi berikan peran **server backup** dan **server database** ke laptop yang pemiliknya punya akses admin. Laptop yang aksesnya terbatas cukup jadi pengguna.

## Setelah setup: cek dengan satu perintah

Di laptop pengguna, Windows maupun Linux:

```bash
npm run cek
```

Perintah ini membaca `.env.local`, mencoba menghubungi server database dan server backup, lalu menunjukkan penyebab kalau gagal. Contohnya:

```
  ✔ .env.local lengkap
  ✔ Server database terhubung (192.168.1.10:3306)
  ✘ Server backup gagal (192.168.1.20:4000): ETIMEDOUT
    → Tidak ada jawaban: port diblokir firewall PC backup, IP salah, atau beda Wi-Fi.
```

Cara membaca kodenya:

- `ETIMEDOUT` → masalahnya di **firewall** laptop tujuan, atau jaringannya tidak sama.
- `ECONNREFUSED` → laptop tujuan bisa dijangkau, tapi **programnya belum jalan**.

Baris pertama hasilnya juga menampilkan IP laptop itu.

---

## Windows

**Pakai PowerShell**, bukan Command Prompt.

| Keperluan | Perintah |
|---|---|
| Lihat IP | `ipconfig` → baris *IPv4 Address* di bagian Wi-Fi |
| Salin file env | `Copy-Item .env.example .env.local` |
| Folder backup | `BACKUP_STORAGE_PATH=D:\Backup-Chat` (atau `C:\Backup-Chat` kalau tidak ada drive D) |

**Kalau `npm` ditolak** dengan pesan *running scripts is disabled on this system*, jalankan sekali (tidak perlu admin):

```powershell
Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
```

**Ubah Wi-Fi jadi Private.** Ini sumber masalah paling sering: Windows menganggap Wi-Fi baru sebagai *Public* dan memblokir koneksi masuk.

Settings → Network & internet → Wi-Fi → (nama Wi-Fi) → Network profile type: **Private network**.

Atau lewat PowerShell (Run as Administrator):

```powershell
Get-NetConnectionProfile                      # lihat nama koneksi dan kategorinya
Set-NetConnectionProfile -InterfaceAlias "Wi-Fi" -NetworkCategory Private
```

**Buka port** (PowerShell, Run as Administrator, cukup sekali):

```powershell
# PC backup
New-NetFirewallRule -DisplayName "Obrolan backup" -Direction Inbound -Protocol TCP -LocalPort 4000 -Action Allow -Profile Private

# Laptop database (mode LAN)
New-NetFirewallRule -DisplayName "Obrolan database" -Direction Inbound -Protocol TCP -LocalPort 3306 -Action Allow -Profile Private
```

Kalau muncul jendela *Windows Defender Firewall has blocked some features* saat menjalankan `node`, centang **Private networks**, lalu klik Allow.

**MariaDB/MySQL di Laragon (laptop database):** Laragon → Menu → MySQL → `my.ini`. Di bawah `[mysqld]`, pastikan ada `bind-address = 0.0.0.0`, lalu restart MySQL dari Laragon.

**Uji dari laptop lain:**

```powershell
Test-NetConnection 192.168.1.20 -Port 4000     # TcpTestSucceeded harus True
```

---

## Linux

| Keperluan | Perintah |
|---|---|
| Lihat IP | `ip -4 addr` → alamat di bagian `wlan0`/`wlp...` |
| Salin file env | `cp .env.example .env.local` |
| Folder backup | `BACKUP_STORAGE_PATH=/home/NAMAMU/backup-chat` |

**Buka port** sesuai firewall yang dipakai distro. Ganti `192.168.1.0/24` dengan jaringan Wi-Fi kalian:

```bash
# Ubuntu/Mint (ufw)
sudo ufw allow from 192.168.1.0/24 to any port 4000 proto tcp     # PC backup
sudo ufw allow from 192.168.1.0/24 to any port 3306 proto tcp     # laptop database

# Fedora (firewalld)
sudo firewall-cmd --permanent --add-port=4000/tcp && sudo firewall-cmd --reload

# Arch: biasanya tidak ada firewall aktif. Cek dengan `sudo nft list ruleset`
```

**MariaDB (laptop database):** cari baris `bind-address` atau `skip-networking` di:

- Ubuntu/Debian: `/etc/mysql/mariadb.conf.d/50-server.cnf`
- Arch/Fedora: `/etc/my.cnf.d/server.cnf`

Ubah menjadi `bind-address = 0.0.0.0`, hapus `skip-networking` kalau ada, lalu `sudo systemctl restart mariadb`.

**Uji dari laptop lain:**

```bash
nc -zv 192.168.1.20 4000
```

---

## Pakai hotspot HP (disarankan untuk demo)

Wi-Fi kampus atau kafe sering memblokir koneksi antar-laptop (*client isolation*). Hotspot HP tidak, jadi semua laptop terhubung ke **hotspot satu HP yang sama**.

**Urutan setiap kali hotspot dinyalakan:**

1. Nyalakan hotspot, lalu sambungkan semua laptop. Jangan matikan hotspot sampai demo selesai.
2. Di Windows, set jaringan hotspot ke **Private**. Windows menganggap setiap jaringan baru sebagai Public.
3. Laptop database dan PC backup mencatat IP-nya (`ipconfig` / `ip -4 addr`), lalu memberikannya ke anggota lain.
4. Semua laptop pengguna memperbarui `DB_HOST` dan `BACKUP_RECEIVER_URL` di `.env.local`, lalu menjalankan ulang `npm run dev`.
5. Semua menjalankan `npm run cek` sampai muncul tanda ✔ semua.

**Yang perlu diketahui:**

- **IP bisa berubah** setiap hotspot dimatikan-nyalakan atau laptop tersambung ulang. Android versi baru bahkan memakai rentang alamat yang berbeda tiap hotspot dinyalakan. Kalau tiba-tiba `ETIMEDOUT`, cek IP dulu.
- **Rentang alamat:** Android memakai `192.168.x.x` atau `10.x.x.x`, iPhone memakai `172.20.10.x`. [database/lan-user.sql](database/lan-user.sql) sudah mengizinkan ketiganya. Untuk aturan `ufw`, sesuaikan rentangnya, misalnya `172.20.10.0/24` untuk iPhone.
- **Mode database LAN tidak butuh kuota.** Hotspot tetap bisa dipakai antar-laptop walaupun data seluler mati.
- **TiDB Cloud** memakai kuota HP. IP publik operator seluler juga sering berganti, jadi *IP Access List* TiDB perlu diperbarui saat demo. Cek IP publik di https://ifconfig.me dari laptop yang tersambung ke hotspot.
- **Batas perangkat:** iPhone hanya menampung sekitar 5 perangkat. Android biasanya 8–10 perangkat. Pastikan cukup untuk semua laptop.

## Jarak jauh: pakai Tailscale

Kalau anggota kelompok sedang di rumah masing-masing, **Tailscale** (gratis) membuat semua laptop seolah berada di satu jaringan lewat internet. Kode tidak perlu diubah. Yang berubah hanya IP di `.env.local`: setiap laptop mendapat IP Tailscale `100.x.x.x` yang **tetap**, tidak berubah seperti IP hotspot.

**1. Pasang dan login (semua laptop)**

- Windows: unduh installer dari https://tailscale.com/download, pasang, lalu login.
- Linux (Arch):
  ```bash
  sudo pacman -S tailscale
  sudo systemctl enable --now tailscaled
  sudo tailscale up            # buka link yang muncul untuk login
  ```

Semua laptop harus masuk ke **tailnet yang sama**. Satu orang membuat akun, lalu mengundang anggota lain lewat https://login.tailscale.com/admin/users (*Invite users*). Paket gratis membatasi jumlah user. Kalau batasnya tidak cukup, pemilik tailnet bisa membagikan laptop tertentu lewat *Share* di halaman *Machines*.

**2. Catat IP Tailscale**

Lihat di aplikasi Tailscale, atau jalankan `tailscale ip -4`. Catat IP **laptop server database** dan **PC backup**, lalu isi di `.env.local` semua laptop (pilihan 1B dan 2A), sama seperti IP hotspot.

**3. Firewall (laptop server database dan PC backup saja)**

```bash
# Linux (ufw): izinkan semua koneksi dari jaringan Tailscale
sudo ufw allow in on tailscale0
```

```powershell
# Windows (PowerShell, Run as Administrator): izinkan hanya dari alamat Tailscale
New-NetFirewallRule -DisplayName "Obrolan backup (Tailscale)" -Direction Inbound -Protocol TCP -LocalPort 4000 -RemoteAddress 100.64.0.0/10 -Action Allow
New-NetFirewallRule -DisplayName "Obrolan database (Tailscale)" -Direction Inbound -Protocol TCP -LocalPort 3306 -RemoteAddress 100.64.0.0/10 -Action Allow
```

**4. Cek koneksi**

Cek antar-laptop dengan `tailscale ping <IP teman>`, lalu jalankan `npm run cek` di setiap laptop sampai semua ✔.

[database/lan-user.sql](database/lan-user.sql) sudah mengizinkan rentang `100.x.x.x`.

## Masalah jaringan lain

- **IP berubah tiap ganti jaringan.** Setelah pindah Wi-Fi atau hotspot, laptop database dan PC backup mengecek IP baru, lalu semua laptop pengguna memperbarui `DB_HOST` dan `BACKUP_RECEIVER_URL`.
- **TiDB Cloud** butuh internet, dan port 4000 keluar tidak boleh diblokir. Tambahkan IP publik jaringan demo di *IP Access List* TiDB.
