import db from "@/lib/db";
import type { SessionUser } from "@/lib/session";

const BACKUP_FORMAT = "obrolan-chat-backup/v1";
const RECEIVER_TIMEOUT_MS = 30_000;

type BackupMessage = {
  id: number;
  from: string;
  body: string;
  sentAt: Date;
};

type Conversation = {
  with: string;
  messages: BackupMessage[];
};

export type UserBackup = {
  format: typeof BACKUP_FORMAT;
  /** Waktu backup menurut jam server database, bukan jam laptop. */
  createdAt: Date;
  owner: SessionUser;
  messageCount: number;
  conversations: Conversation[];
};

type MessageRow = {
  id: number;
  sender_id: number;
  body: string;
  created_at: Date;
  partner_username: string;
};

/** Kesalahan yang pesannya aman ditampilkan ke user, lengkap dengan status HTTP. */
export class BackupError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

/**
 * Menyusun backup berisi percakapan milik satu user saja.
 * Pesan yang sudah dihapus, data user lain, password, dan sesi tidak ikut.
 */
export async function createUserBackup(owner: SessionUser): Promise<UserBackup> {
  const [[clock], [rows]] = await Promise.all([
    db.query("SELECT UTC_TIMESTAMP(3) AS now"),
    db.execute(
      `SELECT m.id, m.sender_id, m.body, m.created_at,
              partner.username AS partner_username
       FROM messages m
       JOIN users partner
         ON partner.id = IF(m.sender_id = ?, m.receiver_id, m.sender_id)
       WHERE (m.sender_id = ? OR m.receiver_id = ?)
         AND m.deleted_at IS NULL
       ORDER BY m.created_at ASC, m.id ASC`,
      [owner.id, owner.id, owner.id]
    ),
  ]);

  const messages = rows as MessageRow[];

  return {
    format: BACKUP_FORMAT,
    createdAt: (clock as Array<{ now: Date }>)[0].now,
    owner,
    messageCount: messages.length,
    conversations: groupByPartner(owner, messages),
  };
}

function groupByPartner(owner: SessionUser, rows: MessageRow[]): Conversation[] {
  const conversations = new Map<string, Conversation>();

  for (const row of rows) {
    const partner = row.partner_username;
    const conversation = conversations.get(partner) ?? { with: partner, messages: [] };

    conversation.messages.push({
      id: row.id,
      from: row.sender_id === owner.id ? owner.username : partner,
      body: row.body,
      sentAt: row.created_at,
    });
    conversations.set(partner, conversation);
  }

  return [...conversations.values()];
}

/** Alamat dan token server backup dari .env.local. */
function receiverConfig() {
  const uploadUrl = process.env.BACKUP_RECEIVER_URL;
  const token = process.env.BACKUP_TOKEN;

  if (!uploadUrl || !token) {
    throw new BackupError(
      "Server backup belum diatur (BACKUP_RECEIVER_URL dan BACKUP_TOKEN di .env.local).",
      503
    );
  }

  return { uploadUrl, token };
}

/** fetch ke server backup; gagal jaringan diubah menjadi BackupError 502. */
async function callReceiver(url: string | URL, init: RequestInit): Promise<Response> {
  try {
    return await fetch(url, { ...init, signal: AbortSignal.timeout(RECEIVER_TIMEOUT_MS) });
  } catch (error) {
    console.error("Backup receiver error:", error);
    throw new BackupError("Server backup tidak bisa dihubungi.", 502);
  }
}

/**
 * Mengirim backup ke server backup (backup-receiver) di PC lain.
 * Mengembalikan lokasi file di PC backup, misalnya "7-salsa/backup_....json".
 */
export async function uploadBackup(backup: UserBackup): Promise<string> {
  const { uploadUrl, token } = receiverConfig();

  const response = await callReceiver(uploadUrl, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "X-Backup-Owner": ownerFolder(backup.owner),
      "X-Backup-Filename": backupFileName(backup.createdAt),
    },
    body: JSON.stringify(backup, null, 2),
  });

  const result = (await response.json().catch(() => ({}))) as {
    savedAs?: string;
    message?: string;
  };

  if (!response.ok || !result.savedAs) {
    throw new BackupError(
      `Server backup menolak (${response.status}): ${result.message ?? "tanpa keterangan"}`,
      502
    );
  }

  return result.savedAs;
}

/** Backup yang dibaca kembali dari file JSON: tanggal masih berupa teks ISO. */
export type StoredBackup = {
  format: string;
  createdAt: string;
  owner: SessionUser;
  conversations: Array<{
    with: string;
    messages: Array<{ id: number; from: string; body: string; sentAt: string }>;
  }>;
};

/**
 * Mengambil backup terbaru milik user dari server backup.
 * Server backup hanya mengirim isi folder user itu sendiri.
 */
export async function downloadLatestBackup(owner: SessionUser): Promise<StoredBackup> {
  const { uploadUrl, token } = receiverConfig();

  // BACKUP_RECEIVER_URL berakhiran /upload; /latest ada di server yang sama.
  const response = await callReceiver(new URL("/latest", uploadUrl), {
    headers: {
      Authorization: `Bearer ${token}`,
      "X-Backup-Owner": ownerFolder(owner),
    },
  });

  const result = (await response.json().catch(() => null)) as
    | (StoredBackup & { message?: string })
    | null;

  if (response.status === 404) {
    throw new BackupError("Belum ada backup. Tekan \"Minta backup\" dulu.", 404);
  }
  if (!response.ok || !result) {
    throw new BackupError(
      `Server backup menolak (${response.status}): ${result?.message ?? "tanpa keterangan"}`,
      502
    );
  }
  if (result.format !== BACKUP_FORMAT || result.owner?.id !== owner.id) {
    throw new BackupError("File backup tidak cocok dengan akun ini.", 422);
  }

  return result;
}

/** Nama folder per user di PC backup. ID menjamin unik, username memudahkan dibaca. */
function ownerFolder(owner: SessionUser): string {
  const safeName = owner.username.replace(/[^a-z0-9_-]/gi, "_");
  return `${owner.id}-${safeName}`;
}

function backupFileName(createdAt: Date): string {
  return `backup_${createdAt.toISOString().replace(/[:.]/g, "-")}.json`;
}
