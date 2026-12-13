// Server backup: menerima backup chat dari server aplikasi (Next.js)
// dan menyimpannya per user di <BACKUP_STORAGE_PATH>/<id-username>/<file>.json
//
//   POST /upload  simpan backup baru (header X-Backup-Owner + X-Backup-Filename)
//   GET  /latest  ambil backup terbaru milik X-Backup-Owner (untuk pemulihan)
//   GET  /health  cek server hidup
//
// Jalankan di PC backup:  node backup-receiver/server.mjs
// Konfigurasi dibaca dari .env.local di folder proyek (section 2 dan 3 di .env.example).

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { Transform } from "node:stream";
import { pipeline } from "node:stream/promises";

const HERE = import.meta.dirname;
const ENV_PATH = path.join(HERE, "..", ".env.local");
if (fs.existsSync(ENV_PATH)) process.loadEnvFile(ENV_PATH);

const PORT = Number(process.env.BACKUP_RECEIVER_PORT || 4000);
const STORAGE_PATH = path.resolve(process.env.BACKUP_STORAGE_PATH || path.join(HERE, "backups"));
const TOKEN = process.env.BACKUP_TOKEN || "";
const MAX_BYTES = 50 * 1024 * 1024;

// Huruf, angka, _ dan - saja: tidak bisa keluar folder lewat "../" atau "\".
const OWNER_PATTERN = /^[A-Za-z0-9_-]{1,80}$/;
const FILENAME_PATTERN = /^[A-Za-z0-9_-]{1,120}\.json$/;

if (!TOKEN) {
  console.error("BACKUP_TOKEN wajib diisi di .env.local");
  process.exit(1);
}

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function sendJson(res, status, body) {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(body));
}

function sha256(value) {
  return crypto.createHash("sha256").update(value).digest();
}

function isAuthorized(req) {
  const header = req.headers.authorization || "";
  const given = header.startsWith("Bearer ") ? header.slice("Bearer ".length) : "";
  // Bandingkan hash agar panjangnya sama dan waktunya konstan.
  return crypto.timingSafeEqual(sha256(given), sha256(TOKEN));
}

function limitSize(maxBytes) {
  let received = 0;
  return new Transform({
    transform(chunk, _encoding, callback) {
      received += chunk.length;
      if (received > maxBytes) {
        callback(new HttpError(413, "File backup terlalu besar"));
      } else {
        callback(null, chunk);
      }
    },
  });
}

async function handleUpload(req) {
  if (!isAuthorized(req)) throw new HttpError(401, "Token salah");

  const owner = readOwner(req);
  const fileName = String(req.headers["x-backup-filename"] || "");
  if (!FILENAME_PATTERN.test(fileName)) throw new HttpError(400, "Header X-Backup-Filename tidak valid");

  const ownerDir = path.join(STORAGE_PATH, owner);
  const target = path.join(ownerDir, fileName);
  await fs.promises.mkdir(ownerDir, { recursive: true });

  try {
    // Flag "wx": backup lama tidak pernah tertimpa.
    await pipeline(req, limitSize(MAX_BYTES), fs.createWriteStream(target, { flags: "wx" }));
    const { size } = await fs.promises.stat(target);
    if (size === 0) throw new HttpError(400, "File backup kosong");
  } catch (error) {
    if (error.code === "EEXIST") throw new HttpError(409, "File backup dengan nama ini sudah ada");
    await fs.promises.unlink(target).catch(() => {});
    throw error;
  }

  const savedAs = `${owner}/${fileName}`;
  console.log(`[${new Date().toISOString()}] Tersimpan: ${savedAs}`);
  return savedAs;
}

function readOwner(req) {
  const owner = String(req.headers["x-backup-owner"] || "");
  if (!OWNER_PATTERN.test(owner)) throw new HttpError(400, "Header X-Backup-Owner tidak valid");
  return owner;
}

/** Mengirim file backup terbaru milik satu user (nama file berisi waktu ISO, jadi urut abjad = urut waktu). */
async function handleLatest(req, res) {
  if (!isAuthorized(req)) throw new HttpError(401, "Token salah");

  const owner = readOwner(req);
  const ownerDir = path.join(STORAGE_PATH, owner);
  const files = await fs.promises.readdir(ownerDir).catch(() => []);
  const latest = files
    .filter((name) => name.startsWith("backup_") && FILENAME_PATTERN.test(name))
    .sort()
    .at(-1);
  if (!latest) throw new HttpError(404, "Belum ada backup untuk user ini");

  const source = path.join(ownerDir, latest);
  const { size } = await fs.promises.stat(source);
  res.writeHead(200, {
    "Content-Type": "application/json",
    "Content-Length": size,
    "X-Backup-File": `${owner}/${latest}`,
  });
  await pipeline(fs.createReadStream(source), res);
  console.log(`[${new Date().toISOString()}] Dikirim untuk pemulihan: ${owner}/${latest}`);
}

const server = http.createServer(async (req, res) => {
  try {
    if (req.method === "GET" && req.url === "/health") {
      return sendJson(res, 200, { success: true });
    }
    if (req.method === "POST" && req.url === "/upload") {
      const savedAs = await handleUpload(req);
      return sendJson(res, 200, { success: true, savedAs });
    }
    if (req.method === "GET" && req.url === "/latest") {
      return await handleLatest(req, res);
    }
    throw new HttpError(404, "Not found");
  } catch (error) {
    const status = error instanceof HttpError ? error.status : 500;
    if (status === 500) console.error(`${req.method} ${req.url} error:`, error);
    if (res.headersSent) return res.destroy();
    sendJson(res, status, { success: false, message: status === 500 ? "Terjadi kesalahan di server backup" : error.message });
  }
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Server backup aktif di http://0.0.0.0:${PORT}/upload`);
  console.log(`Backup disimpan di ${STORAGE_PATH}`);
});
