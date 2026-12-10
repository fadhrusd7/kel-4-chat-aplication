-- =============================================================
-- Query untuk demo ke dosen. Jalankan satu per satu di GUI database
-- (Database Client di VS Code, DBeaver, atau HeidiSQL).
-- Hanya membaca data, tidak mengubah apa pun.
-- Waktu disimpan dalam UTC, lalu ditampilkan dalam WIB (+07:00).
-- =============================================================

USE `chat`;

-- 1. Jam server database: acuan waktu semua laptop (algoritma Cristian).
--    Bandingkan dengan "Jam server" di header aplikasi.
SELECT UTC_TIMESTAMP(3)                               AS utc,
       CONVERT_TZ(UTC_TIMESTAMP(3), '+00:00', '+07:00') AS wib;

-- 2. Daftar user. Password tersimpan sebagai hash bcrypt, bukan teks asli.
SELECT id,
       username,
       CONCAT(LEFT(password_hash, 12), '…')          AS password_hash,
       CONVERT_TZ(created_at, '+00:00', '+07:00')    AS daftar_wib
FROM users
ORDER BY id;

-- 3. Pesan terbaru dari semua laptop. Kirim chat di aplikasi, lalu jalankan
--    ulang query ini: baris baru muncul dengan jam dari server database.
SELECT m.id,
       sender.username                               AS dari,
       receiver.username                             AS ke,
       m.body                                        AS isi,
       CONVERT_TZ(m.created_at, '+00:00', '+07:00')  AS dikirim_wib,
       m.deleted_at IS NOT NULL                      AS dihapus
FROM messages m
JOIN users sender   ON sender.id = m.sender_id
JOIN users receiver ON receiver.id = m.receiver_id
ORDER BY m.created_at DESC, m.id DESC
LIMIT 20;

-- 4. Isi backup satu user: data yang sama dengan yang dikirim ke server backup.
--    Ganti 'salsa' dengan username yang meminta backup.
SET @username = 'salsa';
SELECT m.id,
       sender.username                               AS dari,
       partner.username                              AS lawan_chat,
       m.body                                        AS isi,
       CONVERT_TZ(m.created_at, '+00:00', '+07:00')  AS dikirim_wib
FROM users owner
JOIN messages m     ON owner.id IN (m.sender_id, m.receiver_id)
JOIN users sender   ON sender.id = m.sender_id
JOIN users partner  ON partner.id = IF(m.sender_id = owner.id, m.receiver_id, m.sender_id)
WHERE owner.username = @username
  AND m.deleted_at IS NULL
ORDER BY m.created_at, m.id;

-- 5. Sesi login aktif. Token disimpan sebagai hash SHA-256, bukan token asli.
SELECT u.username,
       CONCAT(LEFT(s.token_hash, 12), '…')           AS token_hash,
       CONVERT_TZ(s.expires_at, '+00:00', '+07:00')  AS berlaku_sampai_wib
FROM sessions s
JOIN users u ON u.id = s.user_id
WHERE s.expires_at > UTC_TIMESTAMP(3)
ORDER BY s.expires_at DESC;

-- 6. Ringkasan per user: jumlah pesan terkirim dan diterima.
SELECT u.username,
       SUM(m.sender_id = u.id)                       AS terkirim,
       SUM(m.receiver_id = u.id)                     AS diterima
FROM users u
LEFT JOIN messages m ON u.id IN (m.sender_id, m.receiver_id) AND m.deleted_at IS NULL
GROUP BY u.id, u.username
ORDER BY u.username;
