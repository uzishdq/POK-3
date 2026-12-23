import assert from "node:assert/strict";
import crypto from "node:crypto";
import { after, afterEach, beforeEach, describe, it, mock } from "node:test";
import bcrypt from "bcryptjs";
import type * as ResetPasswordActions from "../lib/server/action/action-reset-password";
import { LABEL } from "../lib/constan";
import { db } from "../lib/db";

type MockSession = {
  user: {
    id?: string;
    noAnggota?: string;
    email?: string | null;
    role?: string;
  };
} | null;

let mockSession: MockSession = null;

// Patch @/lib/auth export in require.cache before loading action-reset-password.ts
const authPath = require.resolve("../lib/auth");
// eslint-disable-next-line @typescript-eslint/no-require-imports
const originalAuthModule = require(authPath) as Record<string, unknown>;
const originalAuthCacheExports = require.cache[authPath]!.exports;

require.cache[authPath]!.exports = {
  ...originalAuthModule,
  auth: async () => mockSession,
};

// eslint-disable-next-line @typescript-eslint/no-require-imports
const resetActions = require("../lib/server/action/action-reset-password") as typeof ResetPasswordActions;

const {
  validasiResetPassword,
  ResetForgetPassword,
  ResetPasswordAnggota,
  ResetUsernameAnggota,
} = resetActions;

const originalEnv = { ...process.env };

function mockDbSelectMaster(row: Record<string, unknown> | null) {
  const limitFn = mock.fn(async () => (row ? [row] : []));
  const whereFn = mock.fn(() => ({ limit: limitFn }));
  const fromFn = mock.fn(() => ({ where: whereFn }));
  return mock.method(db, "select", (() => ({ from: fromFn })) as unknown as typeof db.select);
}

function mockDbSelectUser(row: { password: string } | null) {
  const limitFn = mock.fn(async () => (row ? [row] : []));
  const whereFn = mock.fn(() => ({ limit: limitFn }));
  const fromFn = mock.fn(() => ({ where: whereFn }));
  return mock.method(db, "select", (() => ({ from: fromFn })) as unknown as typeof db.select);
}

function mockDbUpdate(returningRows: unknown[]) {
  const capturedSets: Record<string, unknown>[] = [];
  const returningFn = mock.fn(async () => returningRows);
  const whereFn = mock.fn(() => ({ returning: returningFn }));
  const setFn = mock.fn((values: Record<string, unknown>) => {
    capturedSets.push(values);
    return { where: whereFn };
  });
  const updateMock = mock.method(
    db,
    "update",
    (() => ({ set: setFn })) as unknown as typeof db.update,
  );
  return { updateMock, capturedSets };
}

describe("action-reset-password", () => {
  beforeEach(() => {
    process.env.NEXTAUTH_SECRET = "unit-test-secret-key-for-hmac";
    mockSession = null;
  });

  afterEach(() => {
    mock.restoreAll();
    process.env = { ...originalEnv };
  });

  after(() => {
    require.cache[authPath]!.exports = originalAuthCacheExports;
  });

  describe("validasiResetPassword", () => {
    it("rejects invalid fields without querying DB", async () => {
      const selectSpy = mock.method(db, "select");
      const res = await validasiResetPassword({ nik: "123", username: "" });
      assert.equal(res.ok, false);
      assert.equal(res.message, LABEL.ERROR.INVALID_FIELD);
      assert.equal(selectSpy.mock.callCount(), 0);
    });

    it("returns not registered when NIK/NIP is not in masterTable", async () => {
      mockDbSelectMaster(null);
      const res = await validasiResetPassword({
        nik: "3201010101010001",
        username: "budi123",
      });
      assert.equal(res.ok, false);
      assert.equal(res.message, "no.ktp / nip tidak terdaftar");
    });

    it("returns mismatch when username does not match master record", async () => {
      mockDbSelectMaster({
        nikMaster: "3201010101010001",
        nipMaster: null,
        username: "otheruser",
      });
      const res = await validasiResetPassword({
        nik: "3201010101010001",
        username: "budi123",
      });
      assert.equal(res.ok, false);
      assert.equal(res.message, "no.ktp / nip tidak sesuai dengan username");
    });

    it("issues HMAC resetToken when NIK matches nikMaster and username matches", async () => {
      mockDbSelectMaster({
        nikMaster: "3201010101010001",
        nipMaster: null,
        username: "budi123",
      });
      const res = await validasiResetPassword({
        nik: "3201010101010001",
        username: "budi123",
      });
      assert.equal(res.ok, true);
      assert.equal(res.username, "budi123");
      assert.ok(typeof res.resetToken === "string" && res.resetToken.includes("."));
    });

    it("issues HMAC resetToken when input matches nipMaster", async () => {
      mockDbSelectMaster({
        nikMaster: "3201010101010001",
        nipMaster: "19900101202001",
        username: "budi123",
      });
      const res = await validasiResetPassword({
        nik: "19900101202001",
        username: "budi123",
      });
      assert.equal(res.ok, true);
      assert.ok(res.resetToken);
    });

    it("returns server error when auth secret is missing", async () => {
      delete process.env.NEXTAUTH_SECRET;
      delete process.env.AUTH_SECRET;
      mockDbSelectMaster({
        nikMaster: "3201010101010001",
        nipMaster: null,
        username: "budi123",
      });
      const res = await validasiResetPassword({
        nik: "3201010101010001",
        username: "budi123",
      });
      assert.equal(res.ok, false);
      assert.equal(res.message, LABEL.ERROR.SERVER);
    });
  });

  describe("ResetForgetPassword", () => {
    it("rejects mismatched password confirmation", async () => {
      const { updateMock } = mockDbUpdate([]);
      const res = await ResetForgetPassword(
        {
          username: "budi123",
          password: "newpassword1",
          confirmPassword: "differentpassword",
        },
        "fake.token",
      );
      assert.equal(res.ok, false);
      assert.equal(res.message, LABEL.ERROR.INVALID_FIELD);
      assert.equal(updateMock.mock.callCount(), 0);
    });

    it("rejects missing, tampered, wrong-username, and expired resetTokens", async () => {
      mockDbSelectMaster({
        nikMaster: "3201010101010001",
        nipMaster: null,
        username: "budi123",
      });
      const verif = await validasiResetPassword({
        nik: "3201010101010001",
        username: "budi123",
      });
      assert.ok(verif.resetToken);

      const { updateMock } = mockDbUpdate([{ username: "budi123" }]);

      // Missing token
      const noToken = await ResetForgetPassword({
        username: "budi123",
        password: "newpassword1",
        confirmPassword: "newpassword1",
      });
      assert.equal(noToken.ok, false);

      // Tampered token
      const tampered = await ResetForgetPassword(
        {
          username: "budi123",
          password: "newpassword1",
          confirmPassword: "newpassword1",
        },
        `${verif.resetToken}x`,
      );
      assert.equal(tampered.ok, false);

      // Token belongs to budi123, attacker tries resetting admin
      const wrongUser = await ResetForgetPassword(
        {
          username: "admin123",
          password: "newpassword1",
          confirmPassword: "newpassword1",
        },
        verif.resetToken,
      );
      assert.equal(wrongUser.ok, false);

      // Expired token
      const expiredPayload = Buffer.from(
        JSON.stringify({ username: "budi123", exp: Date.now() - 1000 }),
      ).toString("base64url");
      const expiredSig = crypto
        .createHmac("sha256", process.env.NEXTAUTH_SECRET!)
        .update(expiredPayload)
        .digest("base64url");
      const expired = await ResetForgetPassword(
        {
          username: "budi123",
          password: "newpassword1",
          confirmPassword: "newpassword1",
        },
        `${expiredPayload}.${expiredSig}`,
      );
      assert.equal(expired.ok, false);
      assert.equal(updateMock.mock.callCount(), 0);
    });

    it("hashes password and updates userTable when token is valid", async () => {
      mockDbSelectMaster({
        nikMaster: "3201010101010001",
        nipMaster: null,
        username: "budi123",
      });
      const verif = await validasiResetPassword({
        nik: "3201010101010001",
        username: "budi123",
      });

      const { updateMock, capturedSets } = mockDbUpdate([{ username: "budi123" }]);
      const res = await ResetForgetPassword(
        {
          username: "budi123",
          password: "newpassword1",
          confirmPassword: "newpassword1",
        },
        verif.resetToken,
      );

      assert.equal(res.ok, true);
      assert.equal(res.message, "reset password berhasil");
      assert.equal(updateMock.mock.callCount(), 1);
      const savedHash = String(capturedSets[0]?.password ?? "");
      assert.notEqual(savedHash, "newpassword1");
      assert.equal(await bcrypt.compare("newpassword1", savedHash), true);
    });

    it("returns failure when user row does not exist on update", async () => {
      mockDbSelectMaster({
        nikMaster: "3201010101010001",
        nipMaster: null,
        username: "budi123",
      });
      const verif = await validasiResetPassword({
        nik: "3201010101010001",
        username: "budi123",
      });

      mockDbUpdate([]);
      const res = await ResetForgetPassword(
        {
          username: "budi123",
          password: "newpassword1",
          confirmPassword: "newpassword1",
        },
        verif.resetToken,
      );
      assert.equal(res.ok, false);
      assert.equal(res.message, "reset password gagal");
    });
  });

  describe("ResetPasswordAnggota", () => {
    it("rejects unauthenticated callers", async () => {
      mockSession = null;
      const res = await ResetPasswordAnggota({
        prevPassword: "oldpassword",
        newPassword: "newpassword1",
        newConfirmPassword: "newpassword1",
      });
      assert.equal(res.ok, false);
      assert.equal(res.message, LABEL.ERROR.NOT_LOGIN);
    });

    it("rejects invalid field schema", async () => {
      mockSession = { user: { id: "u-1", noAnggota: "A-001", email: "budi" } };
      const res = await ResetPasswordAnggota({
        prevPassword: "oldpassword",
        newPassword: "newpassword1",
        newConfirmPassword: "mismatch",
      });
      assert.equal(res.ok, false);
      assert.equal(res.message, LABEL.ERROR.INVALID_FIELD);
    });

    it("rejects when old password does not match", async () => {
      mockSession = { user: { id: "u-1", noAnggota: "A-001", email: "budi" } };
      const oldHash = await bcrypt.hash("actualOldPass", 4);
      mockDbSelectUser({ password: oldHash });

      const res = await ResetPasswordAnggota({
        prevPassword: "wrongOldPass",
        newPassword: "newpassword1",
        newConfirmPassword: "newpassword1",
      });
      assert.equal(res.ok, false);
      assert.equal(res.message, "Password lama tidak sesuai.");
    });

    it("rejects when new password equals old password", async () => {
      mockSession = { user: { id: "u-1", noAnggota: "A-001", email: "budi" } };
      const oldHash = await bcrypt.hash("samepassword1", 4);
      mockDbSelectUser({ password: oldHash });

      const res = await ResetPasswordAnggota({
        prevPassword: "samepassword1",
        newPassword: "samepassword1",
        newConfirmPassword: "samepassword1",
      });
      assert.equal(res.ok, false);
      assert.equal(
        res.message,
        "Password baru tidak boleh sama dengan Password sebelumnya.",
      );
    });

    it("updates user password when old password matches and new password differs", async () => {
      mockSession = { user: { id: "u-1", noAnggota: "A-001", email: "budi" } };
      const oldHash = await bcrypt.hash("oldpassword1", 4);
      mockDbSelectUser({ password: oldHash });
      const { capturedSets } = mockDbUpdate([{ idUser: "u-1" }]);

      const res = await ResetPasswordAnggota({
        prevPassword: "oldpassword1",
        newPassword: "newpassword2",
        newConfirmPassword: "newpassword2",
      });
      assert.equal(res.ok, true);
      assert.equal(res.message, "Reset password berhasil");
      const savedHash = String(capturedSets[0]?.password ?? "");
      assert.equal(await bcrypt.compare("newpassword2", savedHash), true);
    });
  });

  describe("ResetUsernameAnggota", () => {
    it("rejects unauthenticated callers", async () => {
      mockSession = null;
      const res = await ResetUsernameAnggota({
        prevUsername: "budi123",
        newUsername: "budi456",
      });
      assert.equal(res.ok, false);
      assert.equal(res.message, LABEL.ERROR.NOT_LOGIN);
    });

    it("rejects when prevUsername does not match current session username", async () => {
      mockSession = {
        user: { id: "u-1", noAnggota: "A-001", email: "budi123" },
      };
      const res = await ResetUsernameAnggota({
        prevUsername: "otheruser",
        newUsername: "budi456",
      });
      assert.equal(res.ok, false);
      assert.equal(
        res.message,
        "username lama tidak sesuai dengan username saat ini.",
      );
    });

    it("rejects when newUsername equals prevUsername", async () => {
      mockSession = {
        user: { id: "u-1", noAnggota: "A-001", email: "budi123" },
      };
      const res = await ResetUsernameAnggota({
        prevUsername: "budi123",
        newUsername: "budi123",
      });
      assert.equal(res.ok, false);
      assert.equal(
        res.message,
        "username baru harus berbeda dari username lama.",
      );
    });

    it("rejects when newUsername already exists in masterTable", async () => {
      mockSession = {
        user: { id: "u-1", noAnggota: "A-001", email: "budi123" },
      };
      mock.method(
        db.query.masterTable,
        "findFirst",
        async () => ({ username: "budi456" }),
      );

      const res = await ResetUsernameAnggota({
        prevUsername: "budi123",
        newUsername: "budi456",
      });
      assert.equal(res.ok, false);
      assert.equal(res.message, "Username sudah dipakai, Coba Username lain");
    });

    it("updates user, anggota, and master tables in transaction on success", async () => {
      mockSession = {
        user: { id: "u-1", noAnggota: "A-001", email: "budi123" },
      };
      mock.method(db.query.masterTable, "findFirst", async () => undefined);

      let txUpdates = 0;
      mock.method(db, "transaction", (async (
        cb: (tx: {
          update: () => {
            set: () => { where: () => Promise<void> };
          };
        }) => Promise<unknown>,
      ) => {
        const fakeTx = {
          update: () => {
            txUpdates += 1;
            return {
              set: () => ({
                where: async () => undefined,
              }),
            };
          },
        };
        return cb(fakeTx);
      }) as unknown as typeof db.transaction);

      const res = await ResetUsernameAnggota({
        prevUsername: "budi123",
        newUsername: "budi456",
      });
      assert.equal(res.ok, true);
      assert.equal(res.message, "Username berhasil diperbarui.");
      assert.equal(txUpdates, 3);
    });

    it("returns server error if DB transaction fails (e.g. duplicate in userTable)", async () => {
      mockSession = {
        user: { id: "u-1", noAnggota: "A-001", email: "budi123" },
      };
      mock.method(db.query.masterTable, "findFirst", async () => undefined);
      mock.method(db, "transaction", (async () => {
        throw new Error("duplicate key value violates unique constraint");
      }) as unknown as typeof db.transaction);

      const res = await ResetUsernameAnggota({
        prevUsername: "budi123",
        newUsername: "budi456",
      });
      assert.equal(res.ok, false);
      assert.equal(res.message, LABEL.ERROR.SERVER);
    });
  });
});
