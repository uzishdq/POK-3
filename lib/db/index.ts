import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "@/lib/db/schema";

const connectionString = process.env.DATABASE_URL ?? "";

export function shouldUseSsl(urlString: string): boolean {
  if (process.env.DATABASE_SSL === "true") return true;
  if (process.env.DATABASE_SSL === "false") return false;
  if (urlString.includes("sslmode=disable")) return false;
  if (/sslmode=(require|verify-ca|verify-full)/.test(urlString)) return true;

  try {
    const hostname = new URL(urlString).hostname.toLowerCase();
    // Localhost, IPv4/IPv6 loopback, atau nama service Docker (tanpa titik) tidak pakai SSL
    if (
      hostname === "localhost" ||
      hostname === "127.0.0.1" ||
      hostname === "::1" ||
      hostname === "[::1]" ||
      !hostname.includes(".")
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

const globalForDb = globalThis as unknown as {
  postgresClient?: ReturnType<typeof postgres>;
};

const client =
  globalForDb.postgresClient ??
  postgres(connectionString, shouldUseSsl(connectionString) ? { ssl: "require" } : {});

if (process.env.NODE_ENV !== "production") {
  globalForDb.postgresClient = client;
}

export const db = drizzle(client, { schema });
