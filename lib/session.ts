import { createHash } from "crypto";
import type { NextRequest } from "next/server";
import db from "@/lib/db";

export const SESSION_COOKIE = "session_token";

export type SessionUser = {
  id: number;
  username: string;
};

/**
 * Mengambil user yang sedang login dari cookie sesi.
 * Token di cookie dicocokkan dalam bentuk hash SHA-256 dengan tabel sessions.
 */
export async function getSessionUser(request: NextRequest): Promise<SessionUser | null> {
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const tokenHash = createHash("sha256").update(token).digest("hex");
  const [rows] = await db.execute(
    `SELECT users.id, users.username
     FROM sessions
     JOIN users ON users.id = sessions.user_id
     WHERE sessions.token_hash = ?
       AND sessions.expires_at > UTC_TIMESTAMP(3)
     LIMIT 1`,
    [tokenHash]
  );

  return (rows as SessionUser[])[0] ?? null;
}
