import type { Query } from "@/lib/db";
import { RuleError } from "@/server/errors";
import { int } from "@/server/num";

export type LockedUser = {
  id: string;
  availableCents: number;
  escrowCents: number;
  credit: number;
};

export async function lockUser(query: Query, id: string): Promise<LockedUser> {
  const rows = await query(
    `select id, available_cents, escrow_cents, credit from users where id = $1 for update`,
    [id],
  );
  const row = rows[0];
  if (!row) throw new RuleError("找不到这个用户");
  return {
    id: String(row.id),
    availableCents: int(row.available_cents),
    escrowCents: int(row.escrow_cents),
    credit: int(row.credit),
  };
}

export async function lockUsers(query: Query, ids: string[]): Promise<Map<string, LockedUser>> {
  const map = new Map<string, LockedUser>();
  for (const id of [...new Set(ids)].sort()) {
    map.set(id, await lockUser(query, id));
  }
  return map;
}

export async function applyBalance(
  query: Query,
  userId: string,
  availableDelta: number,
  escrowDelta: number,
): Promise<{ availableCents: number; escrowCents: number }> {
  const rows = await query(
    `update users
     set available_cents = available_cents + $2,
         escrow_cents = escrow_cents + $3
     where id = $1
     returning available_cents, escrow_cents`,
    [userId, availableDelta, escrowDelta],
  );
  const row = rows[0];
  if (!row) throw new RuleError("找不到这个用户");
  return { availableCents: int(row.available_cents), escrowCents: int(row.escrow_cents) };
}
