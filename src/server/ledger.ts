import { randomUUID } from "node:crypto";
import type { Query } from "@/lib/db";

export type LedgerType = "escrow" | "reward" | "fee" | "exchange_fee" | "withdrawal";

export async function insertLedger(
  query: Query,
  entry: {
    userId: string;
    type: LedgerType;
    amountCents: number;
    availableDelta: number;
    escrowDelta: number;
    availableAfter: number;
    escrowAfter: number;
    refType: string;
    refId: string;
    note: string;
  },
): Promise<void> {
  await query(
    `insert into ledger (
      id, user_id, entry_type, amount_cents, available_delta, escrow_delta,
      available_after, escrow_after, ref_type, ref_id, note
    ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
    [
      randomUUID(),
      entry.userId,
      entry.type,
      entry.amountCents,
      entry.availableDelta,
      entry.escrowDelta,
      entry.availableAfter,
      entry.escrowAfter,
      entry.refType,
      entry.refId,
      entry.note,
    ],
  );
}
