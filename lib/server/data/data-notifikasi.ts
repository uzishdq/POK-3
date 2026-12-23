"use server";

import { db } from "@/lib/db";
import { notificationsTable } from "@/lib/db/schema";
import { TGetNotifikasi } from "@/lib/types/notifikasi";
import { desc } from "drizzle-orm";

// Query langsung tanpa unstable_cache karena tabel notifications (>2MB) melewati batas cache 2MB Next.js
export async function getNotifikasi() {
  try {
    const result = await db
      .select()
      .from(notificationsTable)
      .orderBy(desc(notificationsTable.tanggalNotification));

    return { ok: true, data: result as TGetNotifikasi[] };
  } catch (error) {
    console.error("error data notifikasi : ", error);
    return { ok: false, data: null };
  }
}
