import assert from "node:assert/strict";
import { after, afterEach, beforeEach, describe, it, mock } from "node:test";
import type * as PinjamanActions from "../lib/server/action/action-pinjaman";
import { LABEL } from "../lib/constan";
import { calculateAsuransi } from "../lib/helper";
import { db } from "../lib/db";
import {
  anggotaTable,
  angsuranTable,
  asuransiTable,
  pengambilanSimpananTable,
  pinjamanTable,
  simpananTable,
} from "../lib/db/schema";

type MockSession = {
  user?: {
    id?: string;
    noAnggota?: string;
    role?: "ADMIN" | "USER" | "BENDAHARA" | "SEKRETARIS";
    statusUser?: "PENDING" | "APPROVED" | "REJECTED";
  };
} | null;

let mockSession: MockSession = null;
const revalidatedTags: string[] = [];
let uploadShouldFail = false;
let notifShouldThrow = false;
const notifCalls: unknown[] = [];

// 1. Stub next/cache (unstable_cache passthrough + revalidateTag spy)
const nextCachePath = require.resolve("next/cache");
// eslint-disable-next-line @typescript-eslint/no-require-imports
const originalNextCache = require(nextCachePath) as Record<string, unknown>;
const originalNextCacheExports = require.cache[nextCachePath]!.exports;
require.cache[nextCachePath]!.exports = {
  ...originalNextCache,
  unstable_cache: (fn: (...args: unknown[]) => unknown) => fn,
  revalidateTag: (tag: string) => {
    revalidatedTags.push(tag);
  },
};

// 2. Stub @/lib/auth
const authPath = require.resolve("../lib/auth");
// eslint-disable-next-line @typescript-eslint/no-require-imports
const originalAuth = require(authPath) as Record<string, unknown>;
const originalAuthExports = require.cache[authPath]!.exports;
require.cache[authPath]!.exports = {
  ...originalAuth,
  auth: async () => mockSession,
};

// 3. Stub @/lib/supabase so uploadImage never hits external storage
const originalSupabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const originalSupabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
process.env.NEXT_PUBLIC_SUPABASE_URL = "https://mock-supabase.local";
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "mock-anon-key";

const supabasePath = require.resolve("../lib/supabase");
const originalSupabaseExports = require.cache[supabasePath]?.exports;
// eslint-disable-next-line @typescript-eslint/no-require-imports
require(supabasePath);
const savedSupabaseExports = require.cache[supabasePath]!.exports;
require.cache[supabasePath]!.exports = {
  __esModule: true,
  default: {
    storage: {
      from: (bucket: string) => ({
        upload: async (name: string) =>
          uploadShouldFail
            ? { data: null, error: { message: "upload failed" } }
            : { data: { path: `${bucket}/${name}` }, error: null },
        getPublicUrl: (name: string) => ({
          data: { publicUrl: `https://mock-storage.local/${bucket}/${name}` },
        }),
      }),
    },
  },
};

// 4. Stub @/lib/server/action/action-notifikasi
const notifActionPath = require.resolve(
  "../lib/server/action/action-notifikasi",
);
// eslint-disable-next-line @typescript-eslint/no-require-imports
const originalNotifMod = require(notifActionPath) as Record<string, unknown>;
const originalNotifExports = require.cache[notifActionPath]!.exports;
require.cache[notifActionPath]!.exports = {
  ...originalNotifMod,
  notifPinjaman: async (arg: unknown) => {
    notifCalls.push(arg);
    if (notifShouldThrow) {
      throw new Error("Notification service unavailable");
    }
  },
};

// eslint-disable-next-line @typescript-eslint/no-require-imports
const pinjamanActions = require("../lib/server/action/action-pinjaman") as typeof PinjamanActions;

const {
  validasiPinjaman,
  insertPinjaman,
  validasiTambahPinjaman,
  tambahPinjaman,
  updateStatusPinjaman,
} = pinjamanActions;

type MockDbState = {
  simpananTotal: number;
  pengambilanTotal: number;
  tanggalLahir: string | null;
  activePinjamanRow: {
    noPinjaman: string;
    statusPinjaman: "PENDING" | "APPROVED" | "REJECTED" | "COMPLETED";
    ajuanPinjaman: string;
    waktuPengembalian: number;
  } | null;
  priorAngsuranSummary: {
    angsuranPinjamanKe: number | null;
    total: string | null;
  };
  lastPinjamanId: string | null;
  lastAngsuranId: string | null;
  lastAsuransiId: string | null;
};

let dbState: MockDbState;

function createDefaultDbState(): MockDbState {
  return {
    simpananTotal: 1000000, // max base = 15.000.000
    pengambilanTotal: 0,
    tanggalLahir: "1990-01-01",
    activePinjamanRow: null,
    priorAngsuranSummary: { angsuranPinjamanKe: null, total: null },
    lastPinjamanId: null,
    lastAngsuranId: null,
    lastAsuransiId: null,
  };
}

function makeFakeImageFile(): File {
  return new File(["fake-image-bytes"], "struk-gaji.jpg", {
    type: "image/jpeg",
  });
}

function setupDbSelectMock() {
  mock.method(db, "select", ((fields?: Record<string, unknown>) => ({
    from: (table: unknown) => {
      const resolveRows = async () => {
        if (table === simpananTable) {
          return [{ total: String(dbState.simpananTotal) }];
        }
        if (table === pengambilanSimpananTable) {
          return [{ total: String(dbState.pengambilanTotal) }];
        }
        if (table === anggotaTable) {
          return dbState.tanggalLahir
            ? [{ tanggalLahir: dbState.tanggalLahir }]
            : [];
        }
        if (table === pinjamanTable) {
          if (fields && "id" in fields) {
            return dbState.lastPinjamanId ? [{ id: dbState.lastPinjamanId }] : [];
          }
          return dbState.activePinjamanRow ? [dbState.activePinjamanRow] : [];
        }
        if (table === angsuranTable) {
          if (fields && "id" in fields) {
            return dbState.lastAngsuranId ? [{ id: dbState.lastAngsuranId }] : [];
          }
          return [dbState.priorAngsuranSummary];
        }
        if (table === asuransiTable) {
          return dbState.lastAsuransiId ? [{ id: dbState.lastAsuransiId }] : [];
        }
        return [];
      };

      const chain = {
        where: () => chain,
        orderBy: () => chain,
        limit: () => chain,
        execute: resolveRows,
        then: (
          onFulfilled: (val: unknown[]) => unknown,
          onRejected?: (err: unknown) => unknown,
        ) => resolveRows().then(onFulfilled, onRejected),
      };
      return chain;
    },
  })) as unknown as typeof db.select);
}

type TxRecordedOps = {
  inserted: { table: unknown; values: unknown }[];
  updated: { table: unknown; values: unknown }[];
};

type MockTxPinjamanRow = {
  statusPinjaman: "PENDING" | "APPROVED" | "REJECTED" | "COMPLETED";
  jumlahDiterima: string;
};

function setupDbTransactionMock(options?: {
  failInsertTable?: unknown;
  updatePinjamanReturns?: unknown[];
  txSelectPinjamanRow?: MockTxPinjamanRow | null;
}) {
  const ops: TxRecordedOps = { inserted: [], updated: [] };

  mock.method(db, "transaction", (async (
    cb: (tx: unknown) => Promise<unknown>,
  ) => {
    const defaultSelectRow: MockTxPinjamanRow | null =
      options?.txSelectPinjamanRow !== undefined
        ? options.txSelectPinjamanRow
        : options?.updatePinjamanReturns?.length === 0
          ? { statusPinjaman: "APPROVED", jumlahDiterima: "500000" }
          : { statusPinjaman: "PENDING", jumlahDiterima: "500000" };

    const fakeTx = {
      select: () => ({
        from: () => ({
          where: () => {
            const resolveTxSelect = async () =>
              defaultSelectRow ? [defaultSelectRow] : [];
            const txChain = {
              for: () => txChain,
              limit: () => txChain,
              then: (
                onFulfilled: (val: unknown[]) => unknown,
                onRejected?: (err: unknown) => unknown,
              ) => resolveTxSelect().then(onFulfilled, onRejected),
            };
            return txChain;
          },
        }),
      }),
      insert: (table: unknown) => ({
        values: (values: unknown) => {
          if (options?.failInsertTable === table) {
            throw new Error("Simulated DB failure during insert");
          }
          ops.inserted.push({ table, values });
          return {
            returning: async () => [values],
          };
        },
      }),
      update: (table: unknown) => ({
        set: (values: unknown) => ({
          where: () => {
            ops.updated.push({ table, values });
            const returnRows =
              table === pinjamanTable && options?.updatePinjamanReturns !== undefined
                ? options.updatePinjamanReturns
                : [{ noPinjaman: "PR-211226-001", statusPinjaman: "APPROVED" }];
            return {
              returning: async () => returnRows,
              then: (
                onFulfilled: (val: unknown) => unknown,
                onRejected?: (err: unknown) => unknown,
              ) => Promise.resolve(returnRows).then(onFulfilled, onRejected),
            };
          },
        }),
      }),
    };
    return cb(fakeTx);
  }) as unknown as typeof db.transaction);

  return ops;
}

describe("action-pinjaman", () => {
  beforeEach(() => {
    dbState = createDefaultDbState();
    mockSession = {
      user: {
        id: "user-1",
        noAnggota: "A-001",
        role: "USER",
        statusUser: "APPROVED",
      },
    };
    revalidatedTags.length = 0;
    notifCalls.length = 0;
    uploadShouldFail = false;
    notifShouldThrow = false;
    setupDbSelectMock();
  });

  afterEach(() => {
    mock.restoreAll();
  });

  after(() => {
    require.cache[nextCachePath]!.exports = originalNextCacheExports;
    require.cache[authPath]!.exports = originalAuthExports;
    require.cache[supabasePath]!.exports =
      originalSupabaseExports ?? savedSupabaseExports;
    require.cache[notifActionPath]!.exports = originalNotifExports;
    if (originalSupabaseUrl === undefined) {
      delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    } else {
      process.env.NEXT_PUBLIC_SUPABASE_URL = originalSupabaseUrl;
    }
    if (originalSupabaseAnonKey === undefined) {
      delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    } else {
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = originalSupabaseAnonKey;
    }
  });

  describe("authorization, roles, and cross-member access", () => {
    it("insertPinjaman rejects unauthenticated user", async () => {
      mockSession = null;
      const res = await insertPinjaman(5000000, {
        noAnggota: "A-001",
        tujuanPinjaman: "Modal Usaha",
        waktuPengembalian: 10,
        jenisPinjaman: "BARANG",
        ajuanPinjaman: 500000,
        strukGaji: makeFakeImageFile(),
        jumlahPenghasilan: 5000000,
      });
      assert.equal(res.ok, false);
      assert.equal(res.message, LABEL.ERROR.NOT_LOGIN);
    });

    it("insertPinjaman rejects submitting loan for another member noAnggota", async () => {
      mockSession = {
        user: { id: "user-1", noAnggota: "A-001", role: "USER", statusUser: "APPROVED" },
      };
      const res = await insertPinjaman(5000000, {
        noAnggota: "A-002",
        tujuanPinjaman: "Modal Usaha",
        waktuPengembalian: 10,
        jenisPinjaman: "BARANG",
        ajuanPinjaman: 500000,
        strukGaji: makeFakeImageFile(),
        jumlahPenghasilan: 5000000,
      });
      assert.equal(res.ok, false);
      assert.equal(res.message, LABEL.ERROR.NOT_ID_USER);
    });

    it("tambahPinjaman rejects unauthenticated caller and USER role", async () => {
      const payload = {
        noAnggota: "A-002",
        tujuanPinjaman: "Modal Usaha",
        tanggalPinjaman: "2026-12-21",
        waktuPengembalian: 10,
        jenisPinjaman: "BARANG",
        ajuanPinjaman: 500000,
        jumlahPenghasilan: 5000000,
        isAngsuran: false,
        angsuran: [],
      };

      mockSession = null;
      const unauth = await tambahPinjaman(5000000, payload);
      assert.equal(unauth.ok, false);
      assert.equal(unauth.message, LABEL.ERROR.NOT_LOGIN);

      mockSession = {
        user: { id: "user-1", noAnggota: "A-001", role: "USER", statusUser: "APPROVED" },
      };
      const asUser = await tambahPinjaman(5000000, payload);
      assert.equal(asUser.ok, false);
      assert.equal(asUser.message, LABEL.ERROR.UNAUTHORIZED);
    });

    it("updateStatusPinjaman rejects unauthenticated caller and USER role", async () => {
      const payload = {
        pinjamanId: "PR-211226-001",
        noAnggota: "A-002",
        jenisPinjaman: "PRODUKTIF",
        action: "APPROVED",
      };

      mockSession = null;
      const unauth = await updateStatusPinjaman(payload);
      assert.equal(unauth.ok, false);
      assert.equal(unauth.message, LABEL.ERROR.NOT_LOGIN);

      mockSession = {
        user: { id: "user-1", noAnggota: "A-001", role: "USER", statusUser: "APPROVED" },
      };
      const asUser = await updateStatusPinjaman(payload);
      assert.equal(asUser.ok, false);
      assert.equal(asUser.message, LABEL.ERROR.UNAUTHORIZED);
    });
  });

  describe("nominal, installment, and max-limit boundaries", () => {
    it("rejects zero, negative, below-minimum, and above-savings-limit amounts even when client passes inflated limit", async () => {
      // Savings = 100.000 => server PRODUKTIF max = 15 * 100.000 = 1.500.000
      dbState.simpananTotal = 100000;
      const txOps = setupDbTransactionMock();

      for (const badAmount of [0, -100000, 49999, 1500001]) {
        const res = await insertPinjaman(50000000, {
          noAnggota: "A-001",
          tujuanPinjaman: "Keperluan Mendesak",
          waktuPengembalian: 10,
          jenisPinjaman: "PRODUKTIF",
          ajuanPinjaman: badAmount,
          strukGaji: makeFakeImageFile(),
          jumlahPenghasilan: 10000000,
        });
        assert.equal(res.ok, false, `Expected ajuan ${badAmount} to be rejected`);
      }

      // Savings = 0 => max = 0 for both PRODUKTIF & BARANG (even minimum 50.000 rejected)
      dbState.simpananTotal = 0;
      const zeroSavingsBarang = await insertPinjaman(750000, {
        noAnggota: "A-001",
        tujuanPinjaman: "Beli Laptop",
        waktuPengembalian: 10,
        jenisPinjaman: "BARANG",
        ajuanPinjaman: 50000,
        strukGaji: makeFakeImageFile(),
        jumlahPenghasilan: 10000000,
      });
      assert.equal(zeroSavingsBarang.ok, false);

      // Zero/negative salary rejected
      dbState.simpananTotal = 1000000;
      for (const badSalary of [0, -500000]) {
        const res = await insertPinjaman(50000000, {
          noAnggota: "A-001",
          tujuanPinjaman: "Keperluan Mendesak",
          waktuPengembalian: 10,
          jenisPinjaman: "BARANG",
          ajuanPinjaman: 100000,
          strukGaji: makeFakeImageFile(),
          jumlahPenghasilan: badSalary,
        });
        assert.equal(res.ok, false, `Expected salary ${badSalary} to be rejected`);
      }

      assert.equal(txOps.inserted.length, 0);
    });

    it("enforces 750.000 cap for BARANG and 50.000.000 cap for PRODUKTIF", async () => {
      // Savings = 10.000.000 => 15x = 150.000.000, capped at 50.000.000
      dbState.simpananTotal = 10000000;
      setupDbTransactionMock();

      const overBarang = await insertPinjaman(50000000, {
        noAnggota: "A-001",
        tujuanPinjaman: "Beli Barang",
        waktuPengembalian: 10,
        jenisPinjaman: "BARANG",
        ajuanPinjaman: 750001,
        strukGaji: makeFakeImageFile(),
        jumlahPenghasilan: 20000000,
      });
      assert.equal(overBarang.ok, false);

      const exactBarang = await insertPinjaman(750000, {
        noAnggota: "A-001",
        tujuanPinjaman: "Beli Barang",
        waktuPengembalian: 10,
        jenisPinjaman: "BARANG",
        ajuanPinjaman: 750000,
        strukGaji: makeFakeImageFile(),
        jumlahPenghasilan: 20000000,
      });
      assert.equal(exactBarang.ok, true);

      const overCapProduktif = await insertPinjaman(100000000, {
        noAnggota: "A-001",
        tujuanPinjaman: "Renovasi Rumah",
        waktuPengembalian: 36,
        jenisPinjaman: "PRODUKTIF",
        ajuanPinjaman: 50000001,
        strukGaji: makeFakeImageFile(),
        jumlahPenghasilan: 20000000,
      });
      assert.equal(overCapProduktif.ok, false);
    });

    it("enforces exact 35% take-home-pay installment boundary and computes exact net amount", async () => {
      // Pinjaman 1.000.000, tenor 10 => admin = 10.000 (1%), cicilan = 100.000 + 10.000 = 110.000
      // 35% * 314.285 = 109.999,75 (< 110.000 => REJECTED)
      // 35% * 314.286 = 110.000,10 (>= 110.000 => ACCEPTED)
      dbState.simpananTotal = 100000; // max 1.500.000
      const txOps = setupDbTransactionMock();

      const justBelow = await insertPinjaman(1500000, {
        noAnggota: "A-001",
        tujuanPinjaman: "Modal Usaha",
        waktuPengembalian: 10,
        jenisPinjaman: "PRODUKTIF",
        ajuanPinjaman: 1000000,
        strukGaji: makeFakeImageFile(),
        jumlahPenghasilan: 314285,
      });
      assert.equal(justBelow.ok, false);

      const exactBoundary = await insertPinjaman(1500000, {
        noAnggota: "A-001",
        tujuanPinjaman: "Modal Usaha",
        waktuPengembalian: 10,
        jenisPinjaman: "PRODUKTIF",
        ajuanPinjaman: 1000000,
        strukGaji: makeFakeImageFile(),
        jumlahPenghasilan: 314286,
      });
      assert.equal(exactBoundary.ok, true);

      // Verify exact business calculation saved in DB:
      // admin = 10.000, premi = calculateAsuransi("1990-01-01", 10, 1.000.000).totalPremi, pelunasan = 0
      const expectedInsurance = calculateAsuransi("1990-01-01", 10, 1000000);
      assert.equal(expectedInsurance.status, true);
      const insertedPinjaman = txOps.inserted.find(
        (op) => op.table === pinjamanTable,
      )?.values as { jumlahDiterima: string };
      const insertedAngsuran = txOps.inserted.find(
        (op) => op.table === angsuranTable,
      )?.values as { jumlahAngsuran: string; angsuranPinjamanKe: number };

      assert.equal(
        insertedPinjaman.jumlahDiterima,
        String(1000000 - (10000 + expectedInsurance.totalPremi)),
      );
      assert.equal(insertedAngsuran.angsuranPinjamanKe, 0);
      assert.equal(insertedAngsuran.jumlahAngsuran, "110000");
    });

    it("validasiPinjaman deducts prior SUDAH_LUNAS_SEBAGIAN payoff from jumlahDiterima", async () => {
      // Prior PRODUKTIF loan: 1.000.000, 1x installment of 110.000? Need >= 50%:
      // 6x installments totaling 660.000 => totalBayar = 660.000 - (10.000 * 6) = 600.000 (60% >= 50%)
      // pelunasan = 1.000.000 - 600.000 + 10.000 = 410.000
      dbState.activePinjamanRow = {
        noPinjaman: "PR-010126-001",
        statusPinjaman: "APPROVED",
        ajuanPinjaman: "1000000",
        waktuPengembalian: 10,
      };
      dbState.priorAngsuranSummary = {
        angsuranPinjamanKe: 6,
        total: "660000",
      };

      const res = await validasiPinjaman(5000000, {
        noAnggota: "A-001",
        tujuanPinjaman: "Renovasi",
        waktuPengembalian: 10,
        jenisPinjaman: "PRODUKTIF",
        ajuanPinjaman: 1000000,
        strukGaji: makeFakeImageFile(),
        jumlahPenghasilan: 5000000,
      });

      assert.equal(res.ok, true);
      assert.ok(res.data);
      const expectedPremi = calculateAsuransi("1990-01-01", 10, 1000000).totalPremi;
      assert.equal(res.data.admin, 10000);
      assert.equal(res.data.monthlyInstallment, 110000);
      assert.equal(res.data.pelunasan, 410000);
      assert.equal(res.data.totalPremi, expectedPremi);
      assert.equal(
        res.data.receive,
        1000000 - (10000 + expectedPremi + 410000),
      );
    });

    it("validasiTambahPinjaman accepts BARANG loan at exact 750.000 limit and rejects PENDING prior loan", async () => {
      mockSession = {
        user: {
          id: "ben-1",
          noAnggota: "A-099",
          role: "BENDAHARA",
          statusUser: "APPROVED",
        },
      };
      const okRes = await validasiTambahPinjaman(750000, {
        noAnggota: "A-002",
        tujuanPinjaman: "Beli Printer",
        tanggalPinjaman: "2026-12-21",
        waktuPengembalian: 10,
        jenisPinjaman: "BARANG",
        ajuanPinjaman: 750000,
        jumlahPenghasilan: 5000000,
        isAngsuran: false,
        angsuran: [],
      });
      assert.equal(okRes.ok, true);
      assert.equal(okRes.data?.admin, 7500);
      assert.equal(okRes.data?.totalPremi, 0);
      assert.equal(okRes.data?.monthlyInstallment, 82500);
      assert.equal(okRes.data?.receive, 742500);

      dbState.activePinjamanRow = {
        noPinjaman: "PB-211226-001",
        statusPinjaman: "PENDING",
        ajuanPinjaman: "500000",
        waktuPengembalian: 10,
      };
      const pendingRes = await validasiTambahPinjaman(750000, {
        noAnggota: "A-002",
        tujuanPinjaman: "Beli Printer",
        tanggalPinjaman: "2026-12-21",
        waktuPengembalian: 10,
        jenisPinjaman: "BARANG",
        ajuanPinjaman: 500000,
        jumlahPenghasilan: 5000000,
        isAngsuran: false,
        angsuran: [],
      });
      assert.equal(pendingRes.ok, false);
    });
  });

  describe("duplicate submissions and duplicate approvals", () => {
    it("insertPinjaman rejects duplicate submission when a PENDING loan of the same type exists", async () => {
      dbState.activePinjamanRow = {
        noPinjaman: "PR-211226-001",
        statusPinjaman: "PENDING",
        ajuanPinjaman: "1000000",
        waktuPengembalian: 10,
      };
      const txOps = setupDbTransactionMock();

      const res = await insertPinjaman(15000000, {
        noAnggota: "A-001",
        tujuanPinjaman: "Modal Usaha",
        waktuPengembalian: 10,
        jenisPinjaman: "PRODUKTIF",
        ajuanPinjaman: 1000000,
        strukGaji: makeFakeImageFile(),
        jumlahPenghasilan: 5000000,
      });

      assert.equal(res.ok, false);
      assert.equal(txOps.inserted.length, 0);
      assert.equal(notifCalls.length, 0);
    });

    it("insertPinjaman rejects when prior loan is BELUM_LUNAS (< 50% paid)", async () => {
      // 1.000.000 loan, 2 installments totaling 220.000 => pokok = 200.000 (20% < 50%)
      dbState.activePinjamanRow = {
        noPinjaman: "PR-010126-001",
        statusPinjaman: "APPROVED",
        ajuanPinjaman: "1000000",
        waktuPengembalian: 10,
      };
      dbState.priorAngsuranSummary = {
        angsuranPinjamanKe: 2,
        total: "220000",
      };
      setupDbTransactionMock();

      const res = await insertPinjaman(15000000, {
        noAnggota: "A-001",
        tujuanPinjaman: "Modal Usaha",
        waktuPengembalian: 10,
        jenisPinjaman: "PRODUKTIF",
        ajuanPinjaman: 1000000,
        strukGaji: makeFakeImageFile(),
        jumlahPenghasilan: 5000000,
      });
      assert.equal(res.ok, false);
    });

    it("updateStatusPinjaman approves PENDING loan once and rejects duplicate approval", async () => {
      mockSession = {
        user: {
          id: "admin-1",
          noAnggota: "A-099",
          role: "BENDAHARA",
          statusUser: "APPROVED",
        },
      };

      // First approval succeeds
      setupDbTransactionMock({
        updatePinjamanReturns: [
          {
            noPinjaman: "PR-211226-001",
            noAnggota: "A-001",
            statusPinjaman: "APPROVED",
          },
        ],
      });
      const first = await updateStatusPinjaman({
        pinjamanId: "PR-211226-001",
        noAnggota: "A-001",
        jenisPinjaman: "PRODUKTIF",
        action: "APPROVED",
      });
      assert.equal(first.ok, true);
      assert.equal(notifCalls.length, 1);
      assert.ok(revalidatedTags.length > 0);

      // Second approval (status no longer PENDING => returning() is empty) fails idempotently
      mock.restoreAll();
      setupDbSelectMock();
      setupDbTransactionMock({ updatePinjamanReturns: [] });
      notifCalls.length = 0;
      revalidatedTags.length = 0;

      const second = await updateStatusPinjaman({
        pinjamanId: "PR-211226-001",
        noAnggota: "A-001",
        jenisPinjaman: "PRODUKTIF",
        action: "APPROVED",
      });
      assert.equal(second.ok, false);
      assert.equal(notifCalls.length, 0);
      assert.equal(revalidatedTags.length, 0);
    });

    it("tambahPinjaman generates unique sequential angsuran IDs for multi-installment history", async () => {
      mockSession = {
        user: {
          id: "bendahara-1",
          noAnggota: "A-099",
          role: "BENDAHARA",
          statusUser: "APPROVED",
        },
      };
      dbState.simpananTotal = 1000000;
      const txOps = setupDbTransactionMock();

      const res = await tambahPinjaman(15000000, {
        noAnggota: "A-002",
        tujuanPinjaman: "Modal Tambahan",
        tanggalPinjaman: "2026-12-21",
        waktuPengembalian: 10,
        jenisPinjaman: "PRODUKTIF",
        ajuanPinjaman: 1000000,
        jumlahPenghasilan: 5000000,
        isAngsuran: true,
        angsuran: [
          {
            tanggalAngsuran: "2026-11-21",
            keAngsuran: 1,
            jumlahAngsuran: 110000,
          },
          {
            tanggalAngsuran: "2026-12-21",
            keAngsuran: 2,
            jumlahAngsuran: 110000,
          },
        ],
      });

      assert.equal(res.ok, true);
      const insertedAngsuran = txOps.inserted.find(
        (op) => op.table === angsuranTable,
      )?.values as { noAngsuran: string }[];
      assert.equal(insertedAngsuran.length, 2);
      assert.notEqual(
        insertedAngsuran[0]?.noAngsuran,
        insertedAngsuran[1]?.noAngsuran,
      );
    });
  });

  describe("mid-transaction failures and rollback behavior", () => {
    it("insertPinjaman fails cleanly without notifications or cache invalidation when angsuran insert fails", async () => {
      setupDbTransactionMock({ failInsertTable: angsuranTable });

      const res = await insertPinjaman(15000000, {
        noAnggota: "A-001",
        tujuanPinjaman: "Modal Usaha",
        waktuPengembalian: 10,
        jenisPinjaman: "PRODUKTIF",
        ajuanPinjaman: 1000000,
        strukGaji: makeFakeImageFile(),
        jumlahPenghasilan: 5000000,
      });

      assert.equal(res.ok, false);
      assert.equal(res.message, LABEL.ERROR.SERVER);
      assert.equal(notifCalls.length, 0);
      assert.equal(revalidatedTags.length, 0);
    });

    it("insertPinjaman keeps committed loan when notification fails after transaction", async () => {
      setupDbTransactionMock();
      notifShouldThrow = true;

      const res = await insertPinjaman(15000000, {
        noAnggota: "A-001",
        tujuanPinjaman: "Modal Usaha",
        waktuPengembalian: 10,
        jenisPinjaman: "BARANG",
        ajuanPinjaman: 500000,
        strukGaji: makeFakeImageFile(),
        jumlahPenghasilan: 5000000,
      });

      assert.equal(res.ok, true);
      assert.ok(revalidatedTags.length > 0);
    });

    it("tambahPinjaman fails cleanly without notifications when asuransi insert fails mid-transaction", async () => {
      mockSession = {
        user: {
          id: "bendahara-1",
          noAnggota: "A-099",
          role: "BENDAHARA",
          statusUser: "APPROVED",
        },
      };
      setupDbTransactionMock({ failInsertTable: asuransiTable });

      const res = await tambahPinjaman(15000000, {
        noAnggota: "A-002",
        tujuanPinjaman: "Renovasi",
        tanggalPinjaman: "2026-12-21",
        waktuPengembalian: 10,
        jenisPinjaman: "PRODUKTIF",
        ajuanPinjaman: 1000000,
        jumlahPenghasilan: 5000000,
        isAngsuran: false,
        angsuran: [],
      });

      assert.equal(res.ok, false);
      assert.equal(notifCalls.length, 0);
      assert.equal(revalidatedTags.length, 0);
    });

    it("updateStatusPinjaman REJECTED updates status without touching prior partial-paid loan", async () => {
      mockSession = {
        user: {
          id: "admin-1",
          noAnggota: "A-099",
          role: "ADMIN",
          statusUser: "APPROVED",
        },
      };
      dbState.activePinjamanRow = {
        noPinjaman: "PR-010126-001",
        statusPinjaman: "APPROVED",
        ajuanPinjaman: "1000000",
        waktuPengembalian: 10,
      };
      dbState.priorAngsuranSummary = {
        angsuranPinjamanKe: 6,
        total: "660000",
      };
      const txOps = setupDbTransactionMock({
        updatePinjamanReturns: [
          {
            noPinjaman: "PR-211226-003",
            noAnggota: "A-001",
            statusPinjaman: "REJECTED",
          },
        ],
      });

      const res = await updateStatusPinjaman({
        pinjamanId: "PR-211226-003",
        noAnggota: "A-001",
        jenisPinjaman: "PRODUKTIF",
        action: "REJECTED",
      });

      assert.equal(res.ok, true);
      assert.equal(txOps.updated.length, 1);
      assert.equal(txOps.inserted.length, 0);
    });

    it("insertPinjaman fails cleanly without DB write when uploadImage fails", async () => {
      uploadShouldFail = true;
      const txOps = setupDbTransactionMock();

      const res = await insertPinjaman(15000000, {
        noAnggota: "A-001",
        tujuanPinjaman: "Modal Usaha",
        waktuPengembalian: 10,
        jenisPinjaman: "BARANG",
        ajuanPinjaman: 500000,
        strukGaji: makeFakeImageFile(),
        jumlahPenghasilan: 5000000,
      });

      assert.equal(res.ok, false);
      assert.equal(res.message, "Gagal upload struk gaji");
      assert.equal(txOps.inserted.length, 0);
    });

    it("updateStatusPinjaman fails cleanly without notifications when payoff angsuran insert fails mid-transaction", async () => {
      mockSession = {
        user: {
          id: "bendahara-1",
          noAnggota: "A-099",
          role: "BENDAHARA",
          statusUser: "APPROVED",
        },
      };
      dbState.activePinjamanRow = {
        noPinjaman: "PR-010126-001",
        statusPinjaman: "APPROVED",
        ajuanPinjaman: "1000000",
        waktuPengembalian: 10,
      };
      dbState.priorAngsuranSummary = {
        angsuranPinjamanKe: 6,
        total: "660000",
      };
      setupDbTransactionMock({
        failInsertTable: angsuranTable,
        updatePinjamanReturns: [
          {
            noPinjaman: "PR-211226-002",
            noAnggota: "A-001",
            statusPinjaman: "APPROVED",
          },
        ],
      });

      const res = await updateStatusPinjaman({
        pinjamanId: "PR-211226-002",
        noAnggota: "A-001",
        jenisPinjaman: "PRODUKTIF",
        action: "APPROVED",
      });

      assert.equal(res.ok, false);
      assert.equal(res.message, LABEL.ERROR.SERVER);
      assert.equal(notifCalls.length, 0);
      assert.equal(revalidatedTags.length, 0);
    });
  });

  describe("clarified role rule: SEKRETARIS allowed on tambahPinjaman and updateStatusPinjaman", () => {
    it("allows SEKRETARIS to add and approve loans (all roles except USER)", async () => {
      mockSession = {
        user: {
          id: "sek-1",
          noAnggota: "A-010",
          role: "SEKRETARIS",
          statusUser: "APPROVED",
        },
      };
      setupDbTransactionMock({
        updatePinjamanReturns: [
          {
            noPinjaman: "PR-211226-010",
            noAnggota: "A-002",
            statusPinjaman: "APPROVED",
          },
        ],
      });

      const addRes = await tambahPinjaman(750000, {
        noAnggota: "A-002",
        tujuanPinjaman: "Beli Alat",
        tanggalPinjaman: "2026-12-21",
        waktuPengembalian: 10,
        jenisPinjaman: "BARANG",
        ajuanPinjaman: 500000,
        jumlahPenghasilan: 5000000,
        isAngsuran: false,
        angsuran: [],
      });
      assert.equal(addRes.ok, true);

      const approveRes = await updateStatusPinjaman({
        pinjamanId: "PR-211226-010",
        noAnggota: "A-002",
        jenisPinjaman: "PRODUKTIF",
        action: "APPROVED",
      });
      assert.equal(approveRes.ok, true);
    });
  });

  describe("bug proof tests for findings 1, 3, and 4 (expected to fail on current code)", () => {
    it("[Finding 1a] validasiPinjaman rejects unauthenticated caller", async () => {
      mockSession = null;
      const res = await validasiPinjaman(5000000, {
        noAnggota: "A-001",
        tujuanPinjaman: "Modal Usaha",
        waktuPengembalian: 10,
        jenisPinjaman: "BARANG",
        ajuanPinjaman: 500000,
        strukGaji: makeFakeImageFile(),
        jumlahPenghasilan: 5000000,
      });
      assert.equal(res.ok, false);
      assert.equal(res.message, LABEL.ERROR.NOT_LOGIN);
    });

    it("[Finding 1b] validasiPinjaman rejects validating another member noAnggota", async () => {
      mockSession = {
        user: { id: "user-1", noAnggota: "A-001", role: "USER", statusUser: "APPROVED" },
      };
      const res = await validasiPinjaman(5000000, {
        noAnggota: "A-002",
        tujuanPinjaman: "Modal Usaha",
        waktuPengembalian: 10,
        jenisPinjaman: "BARANG",
        ajuanPinjaman: 500000,
        strukGaji: makeFakeImageFile(),
        jumlahPenghasilan: 5000000,
      });
      assert.equal(res.ok, false);
      assert.equal(res.message, LABEL.ERROR.NOT_ID_USER);
    });

    it("[Finding 1c] validasiPinjaman enforces server savings limit even when client passes inflated limit", async () => {
      dbState.simpananTotal = 100000; // real max PRODUKTIF = 1.500.000
      const res = await validasiPinjaman(50000000, {
        noAnggota: "A-001",
        tujuanPinjaman: "Modal Usaha",
        waktuPengembalian: 10,
        jenisPinjaman: "PRODUKTIF",
        ajuanPinjaman: 2000000,
        strukGaji: makeFakeImageFile(),
        jumlahPenghasilan: 10000000,
      });
      assert.equal(res.ok, false);
    });

    it("[Finding 1d] validasiTambahPinjaman rejects unauthenticated caller and USER role", async () => {
      const payload = {
        noAnggota: "A-002",
        tujuanPinjaman: "Modal Usaha",
        tanggalPinjaman: "2026-12-21",
        waktuPengembalian: 10,
        jenisPinjaman: "BARANG",
        ajuanPinjaman: 500000,
        jumlahPenghasilan: 5000000,
        isAngsuran: false,
        angsuran: [],
      };

      mockSession = null;
      const unauth = await validasiTambahPinjaman(750000, payload);
      assert.equal(unauth.ok, false);

      mockSession = {
        user: { id: "user-1", noAnggota: "A-001", role: "USER", statusUser: "APPROVED" },
      };
      const asUser = await validasiTambahPinjaman(750000, payload);
      assert.equal(asUser.ok, false);
    });

    it("[Finding 1e] validasiTambahPinjaman enforces server savings limit regardless of client limit", async () => {
      mockSession = {
        user: { id: "ben-1", noAnggota: "A-099", role: "BENDAHARA", statusUser: "APPROVED" },
      };
      dbState.simpananTotal = 100000; // real max PRODUKTIF = 1.500.000
      const res = await validasiTambahPinjaman(50000000, {
        noAnggota: "A-002",
        tujuanPinjaman: "Modal Usaha",
        tanggalPinjaman: "2026-12-21",
        waktuPengembalian: 10,
        jenisPinjaman: "PRODUKTIF",
        ajuanPinjaman: 2000000,
        jumlahPenghasilan: 10000000,
        isAngsuran: false,
        angsuran: [],
      });
      assert.equal(res.ok, false);
    });

    it("[Finding 3a] tambahPinjaman rejects new loan when prior loan is BELUM_LUNAS (< 50%)", async () => {
      mockSession = {
        user: { id: "ben-1", noAnggota: "A-099", role: "BENDAHARA", statusUser: "APPROVED" },
      };
      dbState.activePinjamanRow = {
        noPinjaman: "PR-010126-001",
        statusPinjaman: "APPROVED",
        ajuanPinjaman: "1000000",
        waktuPengembalian: 10,
      };
      dbState.priorAngsuranSummary = {
        angsuranPinjamanKe: 2,
        total: "220000", // 20% < 50% => BELUM_LUNAS
      };
      const txOps = setupDbTransactionMock();

      const res = await tambahPinjaman(15000000, {
        noAnggota: "A-002",
        tujuanPinjaman: "Modal Usaha",
        tanggalPinjaman: "2026-12-21",
        waktuPengembalian: 10,
        jenisPinjaman: "PRODUKTIF",
        ajuanPinjaman: 1000000,
        jumlahPenghasilan: 5000000,
        isAngsuran: false,
        angsuran: [],
      });

      assert.equal(res.ok, false);
      assert.equal(txOps.inserted.length, 0);
    });

    it("[Item 1 & Item 2] prior BARANG SUDAH_LUNAS_SEBAGIAN is deducted and closed in all flows including tambahPinjaman", async () => {
      mockSession = {
        user: { id: "ben-1", noAnggota: "A-099", role: "BENDAHARA", statusUser: "APPROVED" },
      };
      dbState.activePinjamanRow = {
        noPinjaman: "PB-010126-001",
        statusPinjaman: "APPROVED",
        ajuanPinjaman: "750000",
        waktuPengembalian: 10,
      };
      dbState.priorAngsuranSummary = {
        angsuranPinjamanKe: 6,
        total: "495000", // pokok 450.000 (60% >= 50%), admin = 7.500 => pelunasan = 307.500
      };

      const valRes = await validasiTambahPinjaman(750000, {
        noAnggota: "A-002",
        tujuanPinjaman: "Beli Barang",
        tanggalPinjaman: "2026-12-21",
        waktuPengembalian: 10,
        jenisPinjaman: "BARANG",
        ajuanPinjaman: 750000,
        jumlahPenghasilan: 5000000,
        isAngsuran: false,
        angsuran: [],
      });
      assert.equal(valRes.ok, true);
      assert.equal(valRes.data?.pelunasan, 307500);
      assert.equal(valRes.data?.receive, 435000); // 750.000 - (7.500 + 307.500)

      const txOps = setupDbTransactionMock();
      const addRes = await tambahPinjaman(750000, {
        noAnggota: "A-002",
        tujuanPinjaman: "Beli Barang",
        tanggalPinjaman: "2026-12-21",
        waktuPengembalian: 10,
        jenisPinjaman: "BARANG",
        ajuanPinjaman: 750000,
        jumlahPenghasilan: 5000000,
        isAngsuran: false,
        angsuran: [],
      });
      assert.equal(addRes.ok, true);
      const insertedLoan = txOps.inserted.find(
        (op) => op.table === pinjamanTable,
      )?.values as { jumlahDiterima: string };
      assert.equal(insertedLoan.jumlahDiterima, "435000");
      assert.ok(
        txOps.updated.some(
          (op) =>
            op.table === pinjamanTable &&
            (op.values as { statusPinjaman?: string }).statusPinjaman === "COMPLETED",
        ),
        "Expected tambahPinjaman to close prior BARANG loan as COMPLETED",
      );
      assert.ok(
        txOps.inserted.some(
          (op) =>
            op.table === angsuranTable &&
            !Array.isArray(op.values) &&
            (op.values as { pinjamanId?: string; statusAngsuran?: string })
              .pinjamanId === "PB-010126-001" &&
            (op.values as { statusAngsuran?: string }).statusAngsuran === "COMPLETED",
        ),
        "Expected tambahPinjaman to insert COMPLETED payoff angsuran for prior BARANG loan",
      );
    });

    it("[Item 1] updateStatusPinjaman APPROVED closes prior BARANG SUDAH_LUNAS_SEBAGIAN loan", async () => {
      mockSession = {
        user: { id: "ben-1", noAnggota: "A-099", role: "BENDAHARA", statusUser: "APPROVED" },
      };
      dbState.activePinjamanRow = {
        noPinjaman: "PB-010126-001",
        statusPinjaman: "APPROVED",
        ajuanPinjaman: "750000",
        waktuPengembalian: 10,
      };
      dbState.priorAngsuranSummary = {
        angsuranPinjamanKe: 6,
        total: "495000",
      };
      const txOps = setupDbTransactionMock({
        updatePinjamanReturns: [
          {
            noPinjaman: "PB-211226-002",
            noAnggota: "A-002",
            statusPinjaman: "APPROVED",
          },
        ],
      });

      const res = await updateStatusPinjaman({
        pinjamanId: "PB-211226-002",
        noAnggota: "A-002",
        jenisPinjaman: "BARANG",
        action: "APPROVED",
      });
      assert.equal(res.ok, true);
      assert.ok(
        txOps.updated.some(
          (op) =>
            op.table === pinjamanTable &&
            (op.values as { statusPinjaman?: string }).statusPinjaman === "COMPLETED",
        ),
      );
    });

    it("[Item 3] updateStatusPinjaman rejects APPROVED when jumlahDiterima <= 0 with distinct message, allows REJECTED", async () => {
      mockSession = {
        user: { id: "ben-1", noAnggota: "A-099", role: "BENDAHARA", statusUser: "APPROVED" },
      };

      for (const badNet of ["0", "-10000"]) {
        const txOps = setupDbTransactionMock({
          txSelectPinjamanRow: {
            statusPinjaman: "PENDING",
            jumlahDiterima: badNet,
          },
          updatePinjamanReturns: [
            {
              noPinjaman: "PR-211226-099",
              noAnggota: "A-001",
              statusPinjaman: "APPROVED",
            },
          ],
        });

        const approveRes = await updateStatusPinjaman({
          pinjamanId: "PR-211226-099",
          noAnggota: "A-001",
          jenisPinjaman: "PRODUKTIF",
          action: "APPROVED",
        });
        assert.equal(approveRes.ok, false);
        assert.equal(
          approveRes.message,
          "Jumlah pinjaman bersih yang diterima harus lebih dari Rp 0.",
        );
        assert.notEqual(
          approveRes.message,
          "Pinjaman tidak ditemukan atau sudah diproses",
        );
        assert.equal(txOps.updated.length, 0);
      }

      const txOpsReject = setupDbTransactionMock({
        txSelectPinjamanRow: {
          statusPinjaman: "PENDING",
          jumlahDiterima: "-10000",
        },
        updatePinjamanReturns: [
          {
            noPinjaman: "PR-211226-099",
            noAnggota: "A-001",
            statusPinjaman: "REJECTED",
          },
        ],
      });
      const rejectRes = await updateStatusPinjaman({
        pinjamanId: "PR-211226-099",
        noAnggota: "A-001",
        jenisPinjaman: "PRODUKTIF",
        action: "REJECTED",
      });
      assert.equal(rejectRes.ok, true);
      assert.equal(txOpsReject.updated.length, 1);
    });

    it("[Item 5] allows petugas (ADMIN/BENDAHARA/SEKRETARIS) without noAnggota in validasiTambahPinjaman, tambahPinjaman (with upload), and updateStatusPinjaman", async () => {
      for (const role of ["ADMIN", "BENDAHARA", "SEKRETARIS"] as const) {
        mockSession = {
          user: { id: "petugas-no-anggota", role, statusUser: "APPROVED" },
        };
        setupDbTransactionMock({
          txSelectPinjamanRow: {
            statusPinjaman: "PENDING",
            jumlahDiterima: "495000",
          },
          updatePinjamanReturns: [
            {
              noPinjaman: "PB-211226-011",
              noAnggota: "A-002",
              statusPinjaman: "APPROVED",
            },
          ],
        });

        const valRes = await validasiTambahPinjaman(750000, {
          noAnggota: "A-002",
          tujuanPinjaman: "Beli Alat",
          tanggalPinjaman: "2026-12-21",
          waktuPengembalian: 10,
          jenisPinjaman: "BARANG",
          ajuanPinjaman: 500000,
          jumlahPenghasilan: 5000000,
          isAngsuran: false,
          angsuran: [],
        });
        assert.equal(valRes.ok, true, `validasiTambahPinjaman failed for ${role}`);

        const addRes = await tambahPinjaman(750000, {
          noAnggota: "A-002",
          tujuanPinjaman: "Beli Alat",
          tanggalPinjaman: "2026-12-21",
          waktuPengembalian: 10,
          jenisPinjaman: "BARANG",
          ajuanPinjaman: 500000,
          strukGaji: makeFakeImageFile(),
          jumlahPenghasilan: 5000000,
          isAngsuran: false,
          angsuran: [],
        });
        assert.equal(addRes.ok, true, `tambahPinjaman failed for ${role}`);

        const approveRes = await updateStatusPinjaman({
          pinjamanId: "PB-211226-011",
          noAnggota: "A-002",
          jenisPinjaman: "BARANG",
          action: "APPROVED",
        });
        assert.equal(approveRes.ok, true, `updateStatusPinjaman failed for ${role}`);
      }
    });

    it("[Finding 4] insertPinjaman and tambahPinjaman reject loans whose net jumlahDiterima <= 0", async () => {
      // Prior PRODUKTIF loan = 1.000.000, 50% paid (5 installments = 550.000 => totalBayar = 500.000)
      // pelunasan = 1.000.000 - 500.000 + 10.000 = 510.000
      // New loan = 500.000 => jumlahDiterima = 500.000 - (5.000 + premi + 510.000) < 0
      dbState.activePinjamanRow = {
        noPinjaman: "PR-010126-001",
        statusPinjaman: "APPROVED",
        ajuanPinjaman: "1000000",
        waktuPengembalian: 10,
      };
      dbState.priorAngsuranSummary = {
        angsuranPinjamanKe: 5,
        total: "550000",
      };
      const txOps = setupDbTransactionMock();

      const memberRes = await insertPinjaman(15000000, {
        noAnggota: "A-001",
        tujuanPinjaman: "Modal Kecil",
        waktuPengembalian: 10,
        jenisPinjaman: "PRODUKTIF",
        ajuanPinjaman: 500000,
        strukGaji: makeFakeImageFile(),
        jumlahPenghasilan: 5000000,
      });
      assert.equal(memberRes.ok, false);

      mockSession = {
        user: { id: "ben-1", noAnggota: "A-099", role: "BENDAHARA", statusUser: "APPROVED" },
      };
      const adminRes = await tambahPinjaman(15000000, {
        noAnggota: "A-002",
        tujuanPinjaman: "Modal Kecil",
        tanggalPinjaman: "2026-12-21",
        waktuPengembalian: 10,
        jenisPinjaman: "PRODUKTIF",
        ajuanPinjaman: 500000,
        jumlahPenghasilan: 5000000,
        isAngsuran: false,
        angsuran: [],
      });
      assert.equal(adminRes.ok, false);
      assert.equal(txOps.inserted.length, 0);
    });
  });
});
