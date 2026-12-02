import "server-only";
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { sql } from "@/lib/db";

const scryptAsync = promisify(scrypt);
const SESSION_MS = 30 * 24 * 60 * 60 * 1000;

export type User = {
  id: string;
  username: string;
  credit: number;
  availableCents: number;
  escrowCents: number;
};

export const cookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: SESSION_MS / 1000,
};

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString("hex");
  const key = (await scryptAsync(password, salt, 32)) as Buffer;
  return `scrypt$${salt}$${key.toString("hex")}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [scheme, salt, hex] = stored.split("$");
  if (scheme !== "scrypt" || !salt || !hex) return false;
  const key = (await scryptAsync(password, salt, 32)) as Buffer;
  const expected = Buffer.from(hex, "hex");
  if (expected.length !== key.length) return false;
  return timingSafeEqual(key, expected);
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function createSession(userId: string): Promise<string> {
  const token = randomBytes(32).toString("hex");
  await sql(
    `insert into sessions (token_hash, user_id, expires_at) values ($1, $2, $3)`,
    [hashToken(token), userId, new Date(Date.now() + SESSION_MS).toISOString()],
  );
  return token;
}

export async function destroySession(token: string): Promise<void> {
  await sql(`delete from sessions where token_hash = $1`, [hashToken(token)]);
}

function int(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : 0;
}

export async function currentUser(): Promise<User | null> {
  const jar = await cookies();
  const token = jar.get("sid")?.value;
  if (!token) return null;
  const rows = await sql<{
    id: string;
    username: string;
    credit: number;
    available_cents: number;
    escrow_cents: number;
    expires_at: string | Date;
  }>(
    `select u.id, u.username, u.credit, u.available_cents, u.escrow_cents, s.expires_at
     from sessions s
     join users u on u.id = s.user_id
     where s.token_hash = $1`,
    [hashToken(token)],
  );
  const row = rows[0];
  if (!row) return null;
  if (new Date(row.expires_at).getTime() <= Date.now()) {
    await sql(`delete from sessions where token_hash = $1`, [hashToken(token)]);
    return null;
  }
  return {
    id: row.id,
    username: row.username,
    credit: int(row.credit),
    availableCents: int(row.available_cents),
    escrowCents: int(row.escrow_cents),
  };
}

export async function requireUser(): Promise<User> {
  const user = await currentUser();
  if (!user) redirect("/login");
  return user;
}
