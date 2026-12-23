import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { NextRequest } from "next/server";
import { GET as getSendNotif } from "../app/api/notifications/send-notif/route";
import { shouldUseSsl } from "../lib/db";

const originalEnv = { ...process.env };

describe("shouldUseSsl", () => {
  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it("disables SSL for localhost, loopbacks, docker service names, and sslmode=disable", () => {
    delete process.env.DATABASE_SSL;
    assert.equal(
      shouldUseSsl("postgresql://postgres:postgres@localhost:5432/kopkaryag"),
      false,
    );
    assert.equal(
      shouldUseSsl("postgresql://postgres:postgres@127.0.0.1:5432/kopkaryag"),
      false,
    );
    assert.equal(
      shouldUseSsl("postgresql://postgres:postgres@[::1]:5432/kopkaryag"),
      false,
    );
    assert.equal(
      shouldUseSsl("postgresql://postgres:postgres@postgres:5432/kopkaryag"),
      false,
    );
    assert.equal(
      shouldUseSsl(
        "postgresql://user:pass@db.example.com:5432/db?sslmode=disable",
      ),
      false,
    );
  });

  it("enables SSL for remote hosts like Supabase and respects DATABASE_SSL overrides", () => {
    delete process.env.DATABASE_SSL;
    assert.equal(
      shouldUseSsl(
        "postgresql://postgres.ref:pass@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres",
      ),
      true,
    );

    process.env.DATABASE_SSL = "true";
    assert.equal(
      shouldUseSsl("postgresql://postgres:postgres@localhost:5432/kopkaryag"),
      true,
    );

    process.env.DATABASE_SSL = "false";
    assert.equal(
      shouldUseSsl(
        "postgresql://postgres.ref:pass@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres",
      ),
      false,
    );
  });
});

describe("GET /api/notifications/send-notif auth", () => {
  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it("rejects missing, empty, or wrong CRON_SECRET with 401", async () => {
    process.env.CRON_SECRET = "secret-token-123";

    const noHeader = await getSendNotif(
      new NextRequest("http://localhost:3000/api/notifications/send-notif"),
    );
    assert.equal(noHeader.status, 401);

    const wrongToken = await getSendNotif(
      new NextRequest("http://localhost:3000/api/notifications/send-notif", {
        headers: { authorization: "Bearer wrong-token" },
      }),
    );
    assert.equal(wrongToken.status, 401);

    delete process.env.CRON_SECRET;
    const missingEnv = await getSendNotif(
      new NextRequest("http://localhost:3000/api/notifications/send-notif", {
        headers: { authorization: "Bearer undefined" },
      }),
    );
    assert.equal(missingEnv.status, 401);
  });
});
