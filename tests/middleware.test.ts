import assert from "node:assert/strict";
import { after, afterEach, describe, it } from "node:test";
import { NextRequest } from "next/server";
import type * as MiddlewareModule from "../middleware";
import {
  BENDAHARA_ROUTES,
  PUBLIC_ROUTES,
  ROUTES,
} from "../lib/constan";

type MockSession = {
  user?: {
    id?: string;
    noAnggota?: string;
    role?: "ADMIN" | "USER" | "BENDAHARA" | "SEKRETARIS";
    statusUser?: "PENDING" | "APPROVED" | "REJECTED";
  };
} | null;

let mockSession: MockSession = null;

const authPath = require.resolve("../lib/auth");
// eslint-disable-next-line @typescript-eslint/no-require-imports
const originalAuthModule = require(authPath) as Record<string, unknown>;
const originalAuthCacheExports = require.cache[authPath]!.exports;

require.cache[authPath]!.exports = {
  ...originalAuthModule,
  auth: async () => mockSession,
};

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { middleware } = require("../middleware") as typeof MiddlewareModule;

function makeRequest(pathname: string): NextRequest {
  return new NextRequest(`http://localhost:3000${pathname}`);
}

function assertPassThrough(res: Response) {
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("location"), null);
  assert.equal(res.headers.get("x-middleware-next"), "1");
}

function assertRedirect(res: Response, expectedPathname: string) {
  assert.equal(res.status, 307);
  assert.equal(
    res.headers.get("location"),
    `http://localhost:3000${expectedPathname}`,
  );
}

describe("middleware access rules", () => {
  afterEach(() => {
    mockSession = null;
  });

  after(() => {
    require.cache[authPath]!.exports = originalAuthCacheExports;
  });

  describe("unauthenticated user (session = null)", () => {
    it("allows public routes without redirect", async () => {
      for (const route of PUBLIC_ROUTES) {
        const res = await middleware(makeRequest(route));
        assertPassThrough(res);
      }
    });

    it("allows auth API and public notification API routes", async () => {
      for (const path of [
        "/api/auth/signin",
        "/api/notifications/send-notif",
        "/api/notifications/test",
      ]) {
        const res = await middleware(makeRequest(path));
        assertPassThrough(res);
      }
    });

    it("redirects non-public /api/* routes to DEFAULT_LOGIN_REDIRECT when unauthenticated", async () => {
      const res = await middleware(makeRequest("/api/internal-check"));
      assertRedirect(res, ROUTES.AUTH.USER.DASHBOARD);
    });

    it("redirects protected, dashboard, and data-diri routes to login (/)", async () => {
      for (const path of [
        ROUTES.AUTH.USER.DASHBOARD,
        ROUTES.AUTH.PETUGAS.DASHBOARD,
        ROUTES.AUTH.DATA_DIRI,
      ]) {
        const res = await middleware(makeRequest(path));
        assertRedirect(res, ROUTES.PUBLIC.LOGIN);
      }
    });

    it("redirects to login (/) when session exists without user object", async () => {
      mockSession = {};
      const res = await middleware(makeRequest(ROUTES.AUTH.USER.DASHBOARD));
      assertRedirect(res, ROUTES.PUBLIC.LOGIN);
    });
  });

  describe("statusUser = PENDING", () => {
    it("allows public routes and /data-diri", async () => {
      mockSession = {
        user: { id: "u-1", noAnggota: "A-001", role: "USER", statusUser: "PENDING" },
      };

      assertPassThrough(await middleware(makeRequest(ROUTES.PUBLIC.LOGIN)));
      assertPassThrough(await middleware(makeRequest(ROUTES.AUTH.DATA_DIRI)));
    });

    it("redirects /dashboard to /data-diri for PENDING users", async () => {
      mockSession = {
        user: { id: "u-1", noAnggota: "A-001", role: "USER", statusUser: "PENDING" },
      };
      assertRedirect(
        await middleware(makeRequest(ROUTES.AUTH.USER.DASHBOARD)),
        ROUTES.AUTH.DATA_DIRI,
      );

      mockSession = {
        user: { id: "u-2", noAnggota: "A-002", role: "ADMIN", statusUser: "PENDING" },
      };
      assertRedirect(
        await middleware(makeRequest(ROUTES.AUTH.PETUGAS.DASHBOARD)),
        ROUTES.AUTH.DATA_DIRI,
      );
    });

    it("redirects USER accessing /dashboard/petugas to /dashboard before data-diri", async () => {
      mockSession = {
        user: { id: "u-1", noAnggota: "A-001", role: "USER", statusUser: "PENDING" },
      };
      assertRedirect(
        await middleware(makeRequest(ROUTES.AUTH.PETUGAS.DASHBOARD)),
        ROUTES.AUTH.USER.DASHBOARD,
      );
    });
  });

  describe("statusUser = REJECTED", () => {
    it("allows public routes without infinite redirect loop", async () => {
      mockSession = {
        user: { id: "u-1", noAnggota: "A-001", role: "USER", statusUser: "REJECTED" },
      };
      for (const route of PUBLIC_ROUTES) {
        assertPassThrough(await middleware(makeRequest(route)));
      }
    });

    it("blocks /dashboard, /dashboard/petugas, and /data-diri back to login (/)", async () => {
      for (const role of ["USER", "SEKRETARIS", "BENDAHARA", "ADMIN"] as const) {
        mockSession = {
          user: { id: "u-1", noAnggota: "A-001", role, statusUser: "REJECTED" },
        };
        for (const path of [
          ROUTES.AUTH.USER.DASHBOARD,
          ROUTES.AUTH.PETUGAS.DASHBOARD,
          ROUTES.AUTH.DATA_DIRI,
        ]) {
          const res = await middleware(makeRequest(path));
          assertRedirect(res, ROUTES.PUBLIC.LOGIN);
        }
      }
    });
  });

  describe("statusUser = APPROVED across roles", () => {
    it("redirects APPROVED users away from public routes and /data-diri to /dashboard", async () => {
      mockSession = {
        user: { id: "u-1", noAnggota: "A-001", role: "USER", statusUser: "APPROVED" },
      };

      for (const route of [...PUBLIC_ROUTES, ROUTES.AUTH.DATA_DIRI]) {
        const res = await middleware(makeRequest(route));
        assertRedirect(res, ROUTES.AUTH.USER.DASHBOARD);
      }
    });

    it("allows USER on member dashboard routes and blocks /dashboard/petugas", async () => {
      mockSession = {
        user: { id: "u-1", noAnggota: "A-001", role: "USER", statusUser: "APPROVED" },
      };

      assertPassThrough(await middleware(makeRequest(ROUTES.AUTH.USER.DASHBOARD)));
      assertPassThrough(
        await middleware(makeRequest(ROUTES.AUTH.USER.PINJAMAN.PENGAJUAN)),
      );
      assertRedirect(
        await middleware(makeRequest(ROUTES.AUTH.PETUGAS.DASHBOARD)),
        ROUTES.AUTH.USER.DASHBOARD,
      );
      assertRedirect(
        await middleware(makeRequest(ROUTES.AUTH.PETUGAS.POTONG_GAJI)),
        ROUTES.AUTH.USER.DASHBOARD,
      );
    });

    it("allows SEKRETARIS on general petugas/master/notif routes but blocks all BENDAHARA_ROUTES and sub-routes", async () => {
      mockSession = {
        user: {
          id: "u-sek",
          noAnggota: "A-010",
          role: "SEKRETARIS",
          statusUser: "APPROVED",
        },
      };

      for (const allowedPath of [
        ROUTES.AUTH.USER.DASHBOARD,
        ROUTES.AUTH.PETUGAS.DASHBOARD,
        ROUTES.AUTH.PETUGAS.NOTIFIKASI,
        ROUTES.AUTH.PETUGAS.UNDUR_DIRI_ANGGOTA,
        ROUTES.AUTH.PETUGAS.MASTER.ANGGOTA,
        ROUTES.AUTH.PETUGAS.MASTER.KARYAWAN,
      ]) {
        assertPassThrough(await middleware(makeRequest(allowedPath)));
      }

      for (const route of BENDAHARA_ROUTES) {
        assertRedirect(
          await middleware(makeRequest(route)),
          ROUTES.AUTH.PETUGAS.DASHBOARD,
        );
      }

      const bendaharaSubRoutes = [
        ROUTES.AUTH.PETUGAS.SIMPANAN.PENDAFTAR_SIMPANAN("uuid-123"),
        "/dashboard/petugas/setting-simpanan-berjangka/pembagian-simpanan-berjangka",
        ROUTES.AUTH.PETUGAS.SIMPANAN.STRUK_PENGAMBILAN_SIMPANAN("PS-LB-211226-001"),
        ROUTES.AUTH.PETUGAS.PINJAMAN.SURAT_PINJAMAN("PR-211226-001"),
        ROUTES.AUTH.PETUGAS.PINJAMAN.ANGSURAN_ANGGOTA("PR-211226-001"),
        `${ROUTES.AUTH.PETUGAS.LAPORAN}/detail`,
      ];

      for (const subRoute of bendaharaSubRoutes) {
        assertRedirect(
          await middleware(makeRequest(subRoute)),
          ROUTES.AUTH.PETUGAS.DASHBOARD,
        );
      }
    });

    it("allows BENDAHARA and ADMIN on all petugas and bendahara sub-routes", async () => {
      for (const role of ["BENDAHARA", "ADMIN"] as const) {
        mockSession = {
          user: { id: "u-adm", noAnggota: "A-099", role, statusUser: "APPROVED" },
        };

        for (const path of [
          ROUTES.AUTH.PETUGAS.DASHBOARD,
          ROUTES.AUTH.PETUGAS.POTONG_GAJI,
          ROUTES.AUTH.PETUGAS.NOTIFIKASI,
          ROUTES.AUTH.PETUGAS.SIMPANAN.PENDAFTAR_SIMPANAN("uuid-123"),
          ROUTES.AUTH.PETUGAS.PINJAMAN.SURAT_PINJAMAN("PR-211226-001"),
          ROUTES.AUTH.PETUGAS.PINJAMAN.ANGSURAN_ANGGOTA("PR-211226-001"),
        ]) {
          assertPassThrough(await middleware(makeRequest(path)));
        }
      }
    });
  });
});
