import type { PoolConnection, ResultSetHeader, RowDataPacket } from "mysql2/promise";
import db from "@/lib/db";
import { downloadLatestBackup, type StoredBackup } from "@/lib/backup";
import type { SessionUser } from "@/lib/session";

export type RestoreResult = {
  /** Waktu backup yang dipakai (jam server database saat backup dibuat). */
  backupCreatedAt: string;
  /** Pesan yang kembali muncul: dimasukkan ulang atau batal dihapus. */
  restoredCount: number;
  /** Pesan yang sengaja tidak dipulihkan (dihapus lawan chat, akun lawan tidak ada, data rusak). */
  skippedCount: number;
};

type ExistingRow = RowDataPacket & {
  id: number;
  sender_id: number;
  receiver_id: number;
  body: string;
  created_at: Date;
  deleted_at: Date | null;
};

type PlannedMessage = {
  id: number;
  senderId: number;
  receiverId: number;
  body: string;
  sentAt: Date;
};

/**
 * Memulihkan chat user dari backup terbarunya di server backup.
 *
 * Aturan:
 * - Pesan yang hilang dari database dimasukkan lagi dengan waktu kirim aslinya.
 * - Pesan yang dihapus (soft delete) hanya dikembalikan bila pengirimnya user ini;
 *   pesan yang dihapus lawan chat tetap terhapus.
 * - Pesan yang masih ada tidak diubah, jadi pemulihan aman dijalankan berkali-kali.
 */
export async function restoreLatestBackup(owner: SessionUser): Promise<RestoreResult> {
  const backup = await downloadLatestBackup(owner);
  const connection = await db.getConnection();

  try {
    await connection.beginTransaction();
    const result = await applyBackup(connection, owner, backup);
    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

async function applyBackup(
  connection: PoolConnection,
  owner: SessionUser,
  backup: StoredBackup
): Promise<RestoreResult> {
  const partnerIds = await findPartnerIds(connection, backup);
  const [rows] = await connection.query<ExistingRow[]>(
    `SELECT id, sender_id, receiver_id, body, created_at, deleted_at
     FROM messages
     WHERE sender_id = ? OR receiver_id = ?
     FOR UPDATE`,
    [owner.id, owner.id]
  );

  const byId = new Map(rows.map((row) => [row.id, row]));
  const byContent = new Map(rows.map((row) => [contentKey(fromRow(row)), row]));

  let restoredCount = 0;
  let skippedCount = 0;

  for (const conversation of backup.conversations ?? []) {
    const partnerId = partnerIds.get(conversation.with);

    for (const stored of conversation.messages ?? []) {
      const message = partnerId ? planMessage(owner, conversation.with, partnerId, stored) : null;
      if (!message) {
        skippedCount += 1;
        continue;
      }

      const key = contentKey(message);
      const sameId = byId.get(message.id);
      const existing =
        sameId && contentKey(fromRow(sameId)) === key ? sameId : byContent.get(key);

      if (existing) {
        if (!existing.deleted_at) continue; // masih ada, tidak perlu apa-apa
        if (existing.sender_id !== owner.id) {
          skippedCount += 1; // dihapus lawan chat: hargai keputusannya
          continue;
        }
        await connection.execute("UPDATE messages SET deleted_at = NULL WHERE id = ?", [existing.id]);
        existing.deleted_at = null;
        restoredCount += 1;
        continue;
      }

      // Id lama bisa sudah dipakai pesan lain (misal database pernah dikosongkan): pakai id baru.
      const keepId = !byId.has(message.id);
      const [insert] = await connection.execute<ResultSetHeader>(
        keepId
          ? "INSERT INTO messages (id, sender_id, receiver_id, body, created_at) VALUES (?, ?, ?, ?, ?)"
          : "INSERT INTO messages (sender_id, receiver_id, body, created_at) VALUES (?, ?, ?, ?)",
        keepId
          ? [message.id, message.senderId, message.receiverId, message.body, message.sentAt]
          : [message.senderId, message.receiverId, message.body, message.sentAt]
      );

      const inserted: ExistingRow = {
        id: keepId ? message.id : insert.insertId,
        sender_id: message.senderId,
        receiver_id: message.receiverId,
        body: message.body,
        created_at: message.sentAt,
        deleted_at: null,
      } as ExistingRow;
      byId.set(inserted.id, inserted);
      byContent.set(key, inserted);
      restoredCount += 1;
    }
  }

  return { backupCreatedAt: backup.createdAt, restoredCount, skippedCount };
}

/** Username lawan chat di backup → id di database saat ini. */
async function findPartnerIds(connection: PoolConnection, backup: StoredBackup) {
  const usernames = [...new Set((backup.conversations ?? []).map((c) => c.with))].filter(
    (name): name is string => typeof name === "string" && name.length > 0
  );
  if (usernames.length === 0) return new Map<string, number>();

  const [rows] = await connection.query<Array<RowDataPacket & { id: number; username: string }>>(
    "SELECT id, username FROM users WHERE username IN (?)",
    [usernames]
  );
  return new Map(rows.map((row) => [row.username, row.id]));
}

/** Mengubah satu pesan di file backup menjadi baris database, atau null bila datanya tidak valid. */
function planMessage(
  owner: SessionUser,
  partnerName: string,
  partnerId: number,
  stored: StoredBackup["conversations"][number]["messages"][number]
): PlannedMessage | null {
  const sentAt = new Date(stored?.sentAt);
  if (
    !Number.isSafeInteger(stored?.id) ||
    stored.id <= 0 ||
    typeof stored.body !== "string" ||
    stored.body.length === 0 ||
    Number.isNaN(sentAt.getTime())
  ) {
    return null;
  }

  if (stored.from === owner.username) {
    return { id: stored.id, senderId: owner.id, receiverId: partnerId, body: stored.body, sentAt };
  }
  if (stored.from === partnerName) {
    return { id: stored.id, senderId: partnerId, receiverId: owner.id, body: stored.body, sentAt };
  }
  return null;
}

function fromRow(row: ExistingRow): Omit<PlannedMessage, "id"> {
  return {
    senderId: row.sender_id,
    receiverId: row.receiver_id,
    body: row.body,
    sentAt: new Date(row.created_at),
  };
}

/** Pesan yang sama = pengirim, penerima, waktu kirim, dan isi yang sama. */
function contentKey(message: Omit<PlannedMessage, "id">): string {
  return `${message.senderId}>${message.receiverId}@${message.sentAt.getTime()}:${message.body}`;
}
