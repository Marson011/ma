import { randomUUID } from "node:crypto";
import type { Query } from "@/lib/db";
import { formatYuan } from "@/lib/money";
import { applyBalance, lockUser } from "@/server/balance";
import { RuleError } from "@/server/errors";
import { insertLedger } from "@/server/ledger";

export async function requestWithdrawal(query: Query, userId: string, amountCents: number): Promise<void> {
  const user = await lockUser(query, userId);
  if (amountCents > user.availableCents) {
    throw new RuleError("提现金额超过可用余额。托管中的赏金不能提现。");
  }
  const after = await applyBalance(query, userId, -amountCents, 0);
  const id = randomUUID();
  await query(
    `insert into withdrawals (id, user_id, amount_cents, status) values ($1, $2, $3, '已提交')`,
    [id, userId, amountCents],
  );
  await insertLedger(query, {
    userId,
    type: "withdrawal",
    amountCents: -amountCents,
    availableDelta: -amountCents,
    escrowDelta: 0,
    availableAfter: after.availableCents,
    escrowAfter: after.escrowCents,
    refType: "withdrawal",
    refId: id,
    note: `申请提现 ${formatYuan(amountCents)}，状态为已提交`,
  });
}
