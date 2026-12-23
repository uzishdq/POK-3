import { TNotifikasi } from "./types/notifikasi";

function generatePhoneNumber(phoneNumber: string): string {
  const digits = phoneNumber.replace(/[^\d]/g, "");
  if (digits.startsWith("0")) {
    return `62${digits.slice(1)}`;
  }
  return digits;
}

async function parseJsonResponse(res: Response, context: string) {
  const text = await res.text();
  try {
    return { ok: true as const, data: JSON.parse(text) };
  } catch {
    console.error(`[WA:${context}] Invalid JSON response:`, text.slice(0, 300));
    return { ok: false as const, data: null };
  }
}

export const cekNotifWa = async () => {
  const url = process.env.FONNTE_CEK;
  const token = process.env.FONNTE_TOKEN;

  if (!url || !token) {
    console.error("[WA] Missing FONNTE_CEK or FONNTE_TOKEN in environment");
    return {
      ok: false,
      message: "Konfigurasi WhatsApp API tidak lengkap. Hubungi admin.",
    };
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 8000);

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: token,
        Accept: "application/json",
        "User-Agent": "NextJS-App/15",
      },
      signal: controller.signal,
    });

    if (!res.ok) {
      const text = await res.text();
      console.error(`[WA] HTTP ${res.status} - ${text}`);
      return {
        ok: false,
        message: "Server WhatsApp tidak merespons dengan benar.",
      };
    }

    const parsed = await parseJsonResponse(res, "device");
    if (!parsed.ok) {
      return {
        ok: false,
        message: "Format data dari WhatsApp tidak valid.",
      };
    }

    const data = parsed.data;

    if (data?.status === true && data?.device_status === "connect") {
      console.log("[WA] Koneksi WhatsApp (Fonnte): BERHASIL");
      return {
        ok: true,
        message: "WhatsApp siap digunakan",
        data,
      };
    }

    console.warn(
      "[WA] Koneksi Fonnte gagal:",
      data?.reason ?? data?.device_status ?? data
    );
    return {
      ok: false,
      message:
        data?.reason ||
        `Tidak dapat terhubung ke WhatsApp (status: ${data?.device_status ?? "disconnect"}).`,
    };
  } catch (error: unknown) {
    if (error instanceof Error && error.name === "AbortError") {
      console.error("[WA] Request timeout setelah 8 detik");
      return {
        ok: false,
        message: "Koneksi ke WhatsApp terlalu lambat.",
      };
    }

    console.error(
      "[WA] Unexpected error:",
      error instanceof Error ? error.message : error
    );
    return {
      ok: false,
      message: "Layanan WhatsApp sedang bermasalah. Coba lagi nanti.",
    };
  } finally {
    clearTimeout(timeoutId);
  }
};

export type NotifWaResult = {
  ok: boolean;
  retryable?: boolean;
  reason?: string;
};

const RETRYABLE_REASON_KEYWORDS = [
  "disconnected",
  "token",
  "unknown user",
  "quota",
  "limit",
];

export const notifWa = async (
  { noTelpNotification, messageNotification }: TNotifikasi,
  options?: { skipDeviceCheck?: boolean }
): Promise<NotifWaResult> => {
  const url = process.env.FONNTE_URL;
  const token = process.env.FONNTE_TOKEN;

  if (!url || !token) {
    console.error("[WA] Missing FONNTE_URL or FONNTE_TOKEN in environment");
    return { ok: false, retryable: true, reason: "Missing Fonnte config" };
  }

  if (!options?.skipDeviceCheck) {
    const cek = await cekNotifWa();
    if (!cek.ok) {
      return { ok: false, retryable: true, reason: cek.message };
    }
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 10000);

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: token,
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
      },
      body: new URLSearchParams({
        target: generatePhoneNumber(noTelpNotification),
        message: messageNotification,
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      const text = await res.text();
      console.error(`[WA] Send HTTP ${res.status} - ${text}`);
      return {
        ok: false,
        retryable:
          res.status >= 500 ||
          res.status === 429 ||
          res.status === 401 ||
          res.status === 403,
        reason: `HTTP ${res.status}`,
      };
    }

    const parsed = await parseJsonResponse(res, "send");
    if (!parsed.ok) {
      return { ok: false, retryable: true, reason: "Invalid JSON response" };
    }

    if (parsed.data?.status === true) {
      return { ok: true };
    }

    const reason = String(parsed.data?.reason ?? "Unknown Fonnte error");
    const lowerReason = reason.toLowerCase();
    const retryable = RETRYABLE_REASON_KEYWORDS.some((kw) =>
      lowerReason.includes(kw)
    );

    console.warn("[WA] Gagal kirim notif Fonnte:", reason);
    return { ok: false, retryable, reason };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("[WA] Error kirim notif Fonnte:", message);
    return { ok: false, retryable: true, reason: message };
  } finally {
    clearTimeout(timeoutId);
  }
};
