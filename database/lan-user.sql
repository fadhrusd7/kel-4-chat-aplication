-- =============================================================
-- Hanya untuk pilihan "database di laptop teman, satu jaringan".
-- Tidak dipakai bila database ada di TiDB Cloud.
--
-- Jalankan di laptop database sebagai root, SETELAH schema.sql:
--   mariadb -u root -p < database/lan-user.sql
--
-- User `chat` hanya boleh masuk dari alamat jaringan lokal (private),
-- bukan dari internet. Rentang di bawah mencakup hotspot HP
-- (Android: 192.168.x.x atau 10.x.x.x, iPhone: 172.20.10.x), Wi-Fi biasa,
-- dan Tailscale untuk demo jarak jauh (100.x.x.x),
-- jadi tidak perlu diubah setiap ganti jaringan.
--
-- 'chat'@'localhost' dipakai oleh laptop database itu sendiri (DB_HOST=localhost).
--
-- Ganti password di KELIMA baris CREATE USER dengan nilai yang sama.
-- Tanpa mengedit file ini (password tidak tersimpan di file/riwayat shell):
--   read -rs PW && sed "s/ganti-dengan-password-kuat/$PW/" database/lan-user.sql | sudo mariadb
-- =============================================================

CREATE USER IF NOT EXISTS 'chat'@'localhost'   IDENTIFIED BY 'ganti-dengan-password-kuat';
CREATE USER IF NOT EXISTS 'chat'@'192.168.%'   IDENTIFIED BY 'ganti-dengan-password-kuat';
CREATE USER IF NOT EXISTS 'chat'@'10.%'        IDENTIFIED BY 'ganti-dengan-password-kuat';
CREATE USER IF NOT EXISTS 'chat'@'172.20.10.%' IDENTIFIED BY 'ganti-dengan-password-kuat';
CREATE USER IF NOT EXISTS 'chat'@'100.%'       IDENTIFIED BY 'ganti-dengan-password-kuat';

-- Aplikasi hanya butuh baca/tulis data, bukan mengubah struktur tabel.
GRANT SELECT, INSERT, UPDATE, DELETE ON `chat`.* TO 'chat'@'localhost';
GRANT SELECT, INSERT, UPDATE, DELETE ON `chat`.* TO 'chat'@'192.168.%';
GRANT SELECT, INSERT, UPDATE, DELETE ON `chat`.* TO 'chat'@'10.%';
GRANT SELECT, INSERT, UPDATE, DELETE ON `chat`.* TO 'chat'@'172.20.10.%';
GRANT SELECT, INSERT, UPDATE, DELETE ON `chat`.* TO 'chat'@'100.%';
