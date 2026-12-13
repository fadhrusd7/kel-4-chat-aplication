import { unstable_rethrow } from "next/navigation";
import { NextRequest, NextResponse } from "next/server";
import db from "@/lib/db";
import { getSessionUser } from "@/lib/session";

export async function GET(request: NextRequest) {
  try {
    const currentUser = await getSessionUser(request);

    if (!currentUser) {
      return NextResponse.json(
        { success: false, message: "Belum login" },
        { status: 401 }
      );
    }

    const currentUserId = currentUser.id;

    // Ambil semua user selain user yang sedang login
    const [userRows] = await db.execute(
      `SELECT id, username
       FROM users
       WHERE id != ?
       ORDER BY username ASC`,
      [currentUserId]
    );

    return NextResponse.json({
      success: true,
      users: userRows,
    });
  } catch (error) {
    // Sinyal internal Next.js (mis. saat build) harus diteruskan, bukan dianggap error.
    unstable_rethrow(error);
    console.error("Users API error:", error);

    return NextResponse.json(
      { success: false, message: "Terjadi kesalahan pada server" },
      { status: 500 }
    );
  }
}
