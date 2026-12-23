import { auth } from "@/lib/auth";
import { cekNotifWa } from "@/lib/fonnte";
import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

function hasValidCronSecret(request: NextRequest): boolean {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) return false;

  const authHeader = request.headers.get("authorization");
  if (!authHeader) return false;

  const token = authHeader.startsWith("Bearer ")
    ? authHeader.slice(7)
    : authHeader;

  return token === cronSecret;
}

export async function GET(request: NextRequest) {
  try {
    const isCron = hasValidCronSecret(request);

    if (!isCron) {
      const session = await auth();
      if (!session?.user.noAnggota || !session?.user.role) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
      if (session.user.role === "USER") {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
    }

    const notif = await cekNotifWa();

    return NextResponse.json({
      ok: notif.ok,
      message: notif.message,
    });
  } catch (error) {
    console.log("error: ", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
