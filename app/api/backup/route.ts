import { NextRequest, NextResponse } from "next/server";
import { BackupError, createUserBackup, uploadBackup } from "@/lib/backup";
import { getSessionUser } from "@/lib/session";

function fail(status: number, message: string) {
  return NextResponse.json({ success: false, message }, { status });
}

// POST: membuat backup chat milik user yang login, lalu mengirimnya ke server backup.
export async function POST(request: NextRequest) {
  try {
    const user = await getSessionUser(request);
    if (!user) return fail(401, "Belum login");

    const backup = await createUserBackup(user);
    const savedAs = await uploadBackup(backup);

    return NextResponse.json({
      success: true,
      finishedAt: backup.createdAt,
      messageCount: backup.messageCount,
      savedAs,
    });
  } catch (error) {
    if (error instanceof BackupError) return fail(error.status, error.message);

    console.error("Backup error:", error);
    return fail(500, "Terjadi kesalahan pada server");
  }
}
