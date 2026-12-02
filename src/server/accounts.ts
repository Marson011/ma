import { randomUUID } from "node:crypto";
import { sql } from "@/lib/db";
import { hashPassword, verifyPassword } from "@/lib/auth";
import { STARTING_CENTS, STARTING_CREDIT } from "@/lib/money";
import { isUnique, RuleError } from "@/server/errors";

let dummyHash: Promise<string> | undefined;

function dummy(): Promise<string> {
  dummyHash ??= hashPassword("not-a-real-password");
  return dummyHash;
}

export async function registerAccount(username: string, password: string): Promise<string> {
  const passwordHash = await hashPassword(password);
  const id = randomUUID();
  try {
    await sql(
      `insert into users (id, username, password_hash, credit, available_cents, escrow_cents)
       values ($1, $2, $3, $4, $5, 0)`,
      [id, username, passwordHash, STARTING_CREDIT, STARTING_CENTS],
    );
  } catch (error) {
    if (isUnique(error)) throw new RuleError("这个用户名已经有人用了");
    throw error;
  }
  return id;
}

export async function authenticate(username: string, password: string): Promise<string> {
  const rows = await sql<{ id: string; password_hash: string }>(
    `select id, password_hash from users where lower(username) = lower($1)`,
    [username],
  );
  const user = rows[0];
  const stored = user?.password_hash ?? (await dummy());
  const ok = await verifyPassword(password, stored);
  if (!user || !ok) throw new RuleError("用户名或密码不正确");
  return user.id;
}
