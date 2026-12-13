// Cek konfigurasi laptop pengguna: jalan sama di Windows, Linux, dan macOS.
// Pakai:  npm run cek
//
// Membaca .env.local, lalu mencoba menghubungi server database dan server backup.
// Tidak menulis apa pun ke database maupun ke PC backup.

import fs from "node:fs";
import os from "node:os";
import mysql from "mysql2/promise";

const TIMEOUT_MS = 5_000;

const DB_HINTS = {
  ECONNREFUSED: "Laptop database menolak koneksi: MariaDB belum jalan, atau bind-address masih 127.0.0.1.",
  ETIMEDOUT: "Tidak ada jawaban: port diblokir firewall laptop database, IP berubah/salah, beda jaringan, atau Wi-Fi kampus memblokir antar-laptop (pakai hotspot HP/Tailscale).",
  EHOSTUNREACH: "IP tidak terjangkau: pastikan satu Wi-Fi dan IP laptop database belum berubah.",
  ENOTFOUND: "Nama host tidak dikenal: cek ejaan DB_HOST.",
  ER_ACCESS_DENIED_ERROR: "User/password salah, atau IP laptop ini tidak termasuk awalan IP di lan-user.sql.",
  ER_HOST_NOT_PRIVILEGED: "IP laptop ini tidak diizinkan: sesuaikan awalan IP di lan-user.sql.",
  ER_BAD_DB_ERROR: "Database belum dibuat: jalankan database/schema.sql di server database.",
  HANDSHAKE_NO_SSL_SUPPORT: "Database LAN tidak memakai TLS: tambahkan DB_SSL=false di .env.local.",
};

const BACKUP_HINTS = {
  ECONNREFUSED: "PC backup menolak koneksi: backup-receiver belum dijalankan, atau port-nya beda.",
  ETIMEDOUT: "Tidak ada jawaban: port diblokir firewall PC backup, IP berubah/salah, atau beda jaringan (semua harus di hotspot/Tailscale yang sama).",
  EHOSTUNREACH: "IP tidak terjangkau: pastikan satu Wi-Fi dan IP PC backup belum berubah.",
  ENOTFOUND: "Nama host tidak dikenal: cek ejaan BACKUP_RECEIVER_URL.",
};

let failures = 0;

function ok(message) {
  console.log(`  ✔ ${message}`);
}

function fail(message, hint) {
  failures += 1;
  console.log(`  ✘ ${message}`);
  if (hint) console.log(`    → ${hint}`);
}

function errorCode(error) {
  // AbortSignal.timeout() melempar DOMException bernama TimeoutError (code-nya angka, bukan string).
  if (error?.name === "TimeoutError") return "ETIMEDOUT";
  return error?.cause?.code ?? error?.code;
}

function localIPv4() {
  return Object.values(os.networkInterfaces())
    .flat()
    .filter((net) => net && net.family === "IPv4" && !net.internal)
    .map((net) => net.address);
}

function loadEnv() {
  if (!fs.existsSync(".env.local")) {
    fail(".env.local tidak ditemukan", "Salin dulu: cp .env.example .env.local (PowerShell: Copy-Item .env.example .env.local)");
    return false;
  }
  process.loadEnvFile(".env.local");

  const missing = ["DB_HOST", "DB_USER", "DB_PASSWORD", "BACKUP_RECEIVER_URL", "BACKUP_TOKEN"]
    .filter((key) => !process.env[key]);
  if (missing.length) {
    fail(`Belum diisi di .env.local: ${missing.join(", ")}`);
    return false;
  }
  ok(".env.local lengkap");
  return true;
}

/** IP contoh dari .env.example (192.168.x.x) yang belum diganti. */
function isPlaceholder(key) {
  if (!process.env[key].includes("x.x")) return false;
  fail(`${key} masih berisi IP contoh (x.x)`, "Ganti dengan IP asli laptop tersebut di hotspot.");
  return true;
}

async function checkDatabase() {
  if (isPlaceholder("DB_HOST")) return;
  const host = process.env.DB_HOST;
  // Aturan TLS sama dengan lib/db.ts.
  const useTls = process.env.DB_SSL ? process.env.DB_SSL === "true" : host !== "localhost" && host !== "127.0.0.1";
  const target = `${host}:${process.env.DB_PORT || 3306}`;

  try {
    const connection = await mysql.createConnection({
      host,
      port: Number(process.env.DB_PORT || 3306),
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME || "chat",
      connectTimeout: TIMEOUT_MS,
      ...(useTls && { ssl: { minVersion: "TLSv1.2", rejectUnauthorized: true } }),
    });
    await connection.query("SELECT 1 FROM messages LIMIT 1");
    await connection.end();
    ok(`Server database terhubung (${target}${useTls ? ", TLS" : ""})`);
  } catch (error) {
    const code = errorCode(error);
    fail(`Server database gagal (${target}): ${code ?? error.message}`, DB_HINTS[code]);
  }
}

async function checkBackupServer() {
  if (isPlaceholder("BACKUP_RECEIVER_URL")) return;
  const uploadUrl = new URL(process.env.BACKUP_RECEIVER_URL);
  const target = uploadUrl.host;

  try {
    const health = await fetch(new URL("/health", uploadUrl), { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!health.ok) throw new Error(`HTTP ${health.status}`);

    // Tanpa header pemilik: server menolak dengan 400 bila token benar, 401 bila salah. Tidak ada file dibuat.
    const probe = await fetch(uploadUrl, {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.BACKUP_TOKEN}` },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (probe.status === 401) {
      fail(`Server backup terhubung (${target}), tetapi BACKUP_TOKEN salah`, "Samakan dengan BACKUP_TOKEN di .env.local PC backup.");
      return;
    }
    ok(`Server backup terhubung dan token cocok (${target})`);
  } catch (error) {
    const code = errorCode(error);
    fail(`Server backup gagal (${target}): ${code ?? error.message}`, BACKUP_HINTS[code]);
  }
}

console.log(`\nLaptop ini: ${os.platform()} · Node ${process.version} · IP ${localIPv4().join(", ") || "-"}\n`);

if (loadEnv()) {
  await checkDatabase();
  await checkBackupServer();
}

console.log(failures ? `\n${failures} masalah ditemukan.\n` : "\nSemua siap. Jalankan: npm run dev\n");
process.exitCode = failures ? 1 : 0;
