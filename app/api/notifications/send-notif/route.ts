// app/api/notifications/send-notif/route.ts
import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { db } from "@/lib/db";
import { eq, and, asc, isNotNull } from "drizzle-orm";
import { notificationsTable } from "@/lib/db/schema";
import { tagsNotifikasiRevalidate } from "@/lib/constan";
import { cekNotifWa, notifWa } from "@/lib/fonnte";

export const dynamic = "force-dynamic";

function isAuthorizedCron(request: NextRequest): boolean {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) return false;

  const authHeader = request.headers.get("authorization");
  if (!authHeader) return false;

  const token = authHeader.startsWith("Bearer ")
    ? authHeader.slice(7)
    : authHeader;

  const tokenBuf = Buffer.from(token);
  const secretBuf = Buffer.from(cronSecret);
  if (tokenBuf.length !== secretBuf.length) return false;

  return crypto.timingSafeEqual(tokenBuf, secretBuf);
}

export async function GET(request: NextRequest) {
  if (!isAuthorizedCron(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const isActive = await cekNotifWa();

  if (!isActive.ok) {
    return NextResponse.json({ message: isActive.message }, { status: 503 });
  }

  try {
    const pending = await db
      .select()
      .from(notificationsTable)
      .where(
        and(
          eq(notificationsTable.statusNotification, "PENDING"),
          isNotNull(notificationsTable.noTelpNotification)
        )
      )
      .orderBy(
        asc(notificationsTable.tanggalNotification),
        asc(notificationsTable.idNotification)
      )
      .limit(10);

    if (pending.length === 0) {
      return NextResponse.json({ message: "No pending notifications" });
    }

    const results = [];

    for (const notif of pending) {
      const normalizedPhone = notif.noTelpNotification?.replace(/[^\d]/g, "") ?? "";
      const message = notif.messageNotification;

      // Tandai FAILED agar nomor tidak valid tidak menyumbat antrean PENDING
      if (!/^\d{10,15}$/.test(normalizedPhone)) {
        await db
          .update(notificationsTable)
          .set({ statusNotification: "FAILED" })
          .where(eq(notificationsTable.idNotification, notif.idNotification));

        results.push({
          id: notif.idNotification,
          status: "FAILED",
          reason: "Invalid or missing phone number",
        });
        continue;
      }

      const sendResult = await notifWa(
        {
          noTelpNotification: normalizedPhone,
          messageNotification: message,
        },
        { skipDeviceCheck: true }
      );

      if (sendResult.ok) {
        await db
          .update(notificationsTable)
          .set({ statusNotification: "SENT" })
          .where(eq(notificationsTable.idNotification, notif.idNotification));

        results.push({ id: notif.idNotification, status: "SENT" });
      } else if (!sendResult.retryable) {
        await db
          .update(notificationsTable)
          .set({ statusNotification: "FAILED" })
          .where(eq(notificationsTable.idNotification, notif.idNotification));

        results.push({
          id: notif.idNotification,
          status: "FAILED",
          reason: sendResult.reason ?? "Failed to send via WA",
        });
      } else {
        results.push({
          id: notif.idNotification,
          status: "PENDING",
          reason: sendResult.reason ?? "Temporary gateway error",
        });
        break;
      }
    }

    const hasStatusUpdate = results.some(
      (r) => r.status === "SENT" || r.status === "FAILED"
    );
    if (hasStatusUpdate) {
      Array.from(new Set(tagsNotifikasiRevalidate)).forEach((tag) =>
        revalidateTag(tag)
      );
    }

    return NextResponse.json({
      message: "Processed notifications",
      results,
    });
  } catch (err) {
    console.error("Failed to send notifications:", err);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
