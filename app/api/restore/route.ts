import { NextRequest, NextResponse } from "next/server";
import { BackupError } from "@/lib/backup";
import { restoreLatestBackup } from "@/lib/restore";
import { getSessionUser } from "@/lib/session";

function fail(status: number, message: string) {
  return NextResponse.json({ success: false, message }, { status });
}

// POST: memulihkan chat milik user yang login dari backup terbarunya di server backup.
export async function POST(request: NextRequest) {
  try {
    const user = await getSessionUser(request);
    if (!user) return fail(401, "Belum login");

    const result = await restoreLatestBackup(user);
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    if (error instanceof BackupError) return fail(error.status, error.message);

    console.error("Restore error:", error);
    return fail(500, "Terjadi kesalahan pada server");
  }
}
