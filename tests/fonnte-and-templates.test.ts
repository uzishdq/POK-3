import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { YEARS } from "../lib/constan";
import { cekNotifWa, notifWa } from "../lib/fonnte";
import { templatePelunasanPinjamanPetugas } from "../lib/template-notif";

const originalFetch = globalThis.fetch;
const originalEnv = { ...process.env };

function mockJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("Fonnte client (cekNotifWa & notifWa)", () => {
  beforeEach(() => {
    process.env.FONNTE_TOKEN = "test-device-token";
    process.env.FONNTE_URL = "https://api.fonnte.com/send";
    process.env.FONNTE_CEK = "https://api.fonnte.com/device";
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    process.env = { ...originalEnv };
  });

  it("fails gracefully when Fonnte env vars are missing", async () => {
    delete process.env.FONNTE_TOKEN;
    const cek = await cekNotifWa();
    assert.equal(cek.ok, false);

    const sent = await notifWa(
      { noTelpNotification: "081234567890", messageNotification: "Halo" },
      { skipDeviceCheck: true },
    );
    assert.equal(sent.ok, false);
    assert.equal(sent.retryable, true);
  });

  it("cekNotifWa validates connect status and sends Authorization header", async () => {
    let capturedAuth: string | null = null;
    globalThis.fetch = async (_input, init) => {
      const headers = new Headers(init?.headers);
      capturedAuth = headers.get("Authorization");
      return mockJsonResponse({ status: true, device_status: "connect" });
    };

    const okRes = await cekNotifWa();
    assert.equal(okRes.ok, true);
    assert.equal(capturedAuth, "test-device-token");

    globalThis.fetch = async () =>
      mockJsonResponse({ status: true, device_status: "disconnect" });
    const discRes = await cekNotifWa();
    assert.equal(discRes.ok, false);
  });

  it("skips redundant /device call when skipDeviceCheck is true and normalizes phone", async () => {
    let calls = 0;
    let capturedBody = "";

    globalThis.fetch = async (_input, init) => {
      calls += 1;
      capturedBody = String(init?.body ?? "");
      return mockJsonResponse({ status: true, detail: "success" });
    };

    const res = await notifWa(
      { noTelpNotification: "+62 812-3456-7890", messageNotification: "Test" },
      { skipDeviceCheck: true },
    );

    assert.equal(res.ok, true);
    assert.equal(calls, 1);
    const params = new URLSearchParams(capturedBody);
    assert.equal(params.get("target"), "6281234567890");
    assert.equal(params.get("message"), "Test");
  });

  it("classifies HTTP 401/403/429/500 as retryable and target invalid as non-retryable", async () => {
    for (const status of [401, 403, 429, 500]) {
      globalThis.fetch = async () => mockJsonResponse({ error: "fail" }, status);
      const res = await notifWa(
        { noTelpNotification: "081234567890", messageNotification: "Test" },
        { skipDeviceCheck: true },
      );
      assert.equal(res.ok, false);
      assert.equal(res.retryable, true, `HTTP ${status} should be retryable`);
    }

    globalThis.fetch = async () =>
      mockJsonResponse({ status: false, reason: "target invalid" });
    const invalidTarget = await notifWa(
      { noTelpNotification: "081234567890", messageNotification: "Test" },
      { skipDeviceCheck: true },
    );
    assert.equal(invalidTarget.ok, false);
    assert.equal(invalidTarget.retryable, false);

    globalThis.fetch = async () =>
      mockJsonResponse({ status: false, reason: "device disconnected" });
    const disconnected = await notifWa(
      { noTelpNotification: "081234567890", messageNotification: "Test" },
      { skipDeviceCheck: true },
    );
    assert.equal(disconnected.ok, false);
    assert.equal(disconnected.retryable, true);
  });
});

describe("Notification template and YEARS constant", () => {
  it("renders loan type and current year dynamically in templatePelunasanPinjamanPetugas", () => {
    const msg = templatePelunasanPinjamanPetugas({
      namaPetugas: "Admin",
      role: "BENDAHARA",
      nama: "Budi",
      namaUnitkerja: "SMP",
      pinjamanId: "PB-211226-001",
      jenisPelunasanPinjaman: "CASH",
      buktiPelunasan: "https://example.com/img.jpg",
      angsuranKePelunasanPinjaman: 3,
      sudahDibayarkan: "300000",
      jumlahPelunasanPinjaman: "450000",
      noPelunasanPinjaman: "PP-CH-211226-001",
      tanggalPelunasanPinjaman: "2026-12-21",
      statusPelunasanPinjaman: "PENDING",
    });

    assert.ok(msg.includes("Jenis Pinjaman: BARANG"));
    assert.ok(!msg.includes("Jenis Pinjaman: jenisPinjaman"));
    assert.ok(msg.includes(`KOPKAR YAG ${new Date().getFullYear()}`));
  });

  it("includes dynamic future years in YEARS", () => {
    assert.equal(YEARS[0], "2022");
    assert.ok(YEARS.includes(String(new Date().getFullYear() + 1)));
  });
});
