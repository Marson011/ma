import { randomUUID } from "node:crypto";
import type { Query } from "@/lib/db";
import { exchangeFeeCents, formatYuan } from "@/lib/money";
import { applyBalance, lockUsers } from "@/server/balance";
import { isUnique, RuleError } from "@/server/errors";
import { insertLedger } from "@/server/ledger";
import { flag, int } from "@/server/num";

type ItemRow = {
  id: string;
  owner_id: string;
  title: string;
  declared_value_cents: number;
  status: string;
};

type ThreadRow = {
  id: string;
  item_low_id: string;
  item_high_id: string;
  low_confirmed: boolean;
  high_confirmed: boolean;
  status: string;
};

function orderedPair(a: string, b: string): [string, string] {
  return a < b ? [a, b] : [b, a];
}

async function lockItem(query: Query, id: string): Promise<ItemRow> {
  const rows = await query<ItemRow>(
    `select id, owner_id, title, declared_value_cents, status from items where id = $1 for update`,
    [id],
  );
  const item = rows[0];
  if (!item) throw new RuleError("找不到这件物品");
  return { ...item, declared_value_cents: int(item.declared_value_cents) };
}

async function lockThread(query: Query, id: string): Promise<ThreadRow> {
  const rows = await query<ThreadRow>(
    `select id, item_low_id, item_high_id, low_confirmed, high_confirmed, status
     from exchange_threads where id = $1 for update`,
    [id],
  );
  const thread = rows[0];
  if (!thread) throw new RuleError("找不到这段沟通");
  return {
    ...thread,
    low_confirmed: flag(thread.low_confirmed),
    high_confirmed: flag(thread.high_confirmed),
  };
}

async function ownersOf(query: Query, lowId: string, highId: string) {
  const rows = await query<{ id: string; owner_id: string }>(
    `select id, owner_id from items where id = $1 or id = $2`,
    [lowId, highId],
  );
  const low = rows.find((row) => row.id === lowId);
  const high = rows.find((row) => row.id === highId);
  if (!low || !high) throw new RuleError("找不到这件物品");
  return { lowOwner: low.owner_id, highOwner: high.owner_id };
}

export async function createItem(
  query: Query,
  userId: string,
  input: { title: string; description: string; declaredValueCents: number; wants: string[] },
): Promise<string> {
  const id = randomUUID();
  await query(
    `insert into items (id, owner_id, title, description, declared_value_cents, status)
     values ($1, $2, $3, $4, $5, 'listed')`,
    [id, userId, input.title, input.description, input.declaredValueCents],
  );
  for (const [position, label] of input.wants.entries()) {
    await query(
      `insert into item_wants (item_id, position, label) values ($1, $2, $3)`,
      [id, position, label],
    );
  }
  return id;
}

export async function openThread(
  query: Query,
  viewerId: string,
  targetItemId: string,
  offerItemId: string,
): Promise<void> {
  if (targetItemId === offerItemId) throw new RuleError("请选择另一件物品");
  const [lowId, highId] = orderedPair(targetItemId, offerItemId);
  const low = await lockItem(query, lowId);
  const high = await lockItem(query, highId);
  const offer = low.id === offerItemId ? low : high;
  const target = low.id === targetItemId ? low : high;
  if (offer.owner_id !== viewerId) throw new RuleError("只能用你自己挂出的物品来换");
  if (target.owner_id === viewerId) throw new RuleError("不能和自己的物品交换");
  if (target.status !== "listed" || offer.status !== "listed") {
    throw new RuleError("有一件物品已经不在架上");
  }
  try {
    await query(
      `insert into exchange_threads (id, item_low_id, item_high_id, opened_by, status)
       values ($1, $2, $3, $4, 'open')`,
      [randomUUID(), lowId, highId, viewerId],
    );
  } catch (error) {
    if (isUnique(error)) throw new RuleError("你们已经在谈这两件物品");
    throw error;
  }
}

export async function postExchangeMessage(
  query: Query,
  threadId: string,
  userId: string,
  body: string,
): Promise<void> {
  const thread = await lockThread(query, threadId);
  if (thread.status !== "open") throw new RuleError("这段沟通已经结束，不能再发消息");
  const owners = await ownersOf(query, thread.item_low_id, thread.item_high_id);
  if (userId !== owners.lowOwner && userId !== owners.highOwner) {
    throw new RuleError("只有双方可以在这里说话");
  }
  await query(
    `insert into exchange_messages (id, thread_id, sender_id, body) values ($1, $2, $3, $4)`,
    [randomUUID(), threadId, userId, body],
  );
}

async function chargeFee(
  query: Query,
  userId: string,
  availableCents: number,
  fee: number,
  threadId: string,
  note: string,
): Promise<void> {
  if (availableCents < fee) {
    throw new RuleError("你或对方的可用余额不够支付交换服务费（各自申报价值的 10%）。这次确认没有生效，也没有扣款。");
  }
  const after = await applyBalance(query, userId, -fee, 0);
  await insertLedger(query, {
    userId,
    type: "exchange_fee",
    amountCents: -fee,
    availableDelta: -fee,
    escrowDelta: 0,
    availableAfter: after.availableCents,
    escrowAfter: after.escrowCents,
    refType: "exchange",
    refId: threadId,
    note,
  });
  await query(
    `insert into platform_fees (id, source_type, source_id, assessed_user_id, amount_cents)
     values ($1, 'exchange', $2, $3, $4)`,
    [randomUUID(), threadId, userId, fee],
  );
}

export async function confirmExchange(query: Query, viewerId: string, threadId: string): Promise<string> {
  const thread = await lockThread(query, threadId);
  if (thread.status !== "open") throw new RuleError("这个交换已经结束了");
  const low = await lockItem(query, thread.item_low_id);
  const high = await lockItem(query, thread.item_high_id);
  if (low.status !== "listed" || high.status !== "listed") {
    throw new RuleError("有一件物品已经换出，不能再确认");
  }
  const mineIsLow = low.owner_id === viewerId;
  const mineIsHigh = high.owner_id === viewerId;
  if (!mineIsLow && !mineIsHigh) throw new RuleError("只有双方可以确认交换");
  const already = mineIsLow ? thread.low_confirmed : thread.high_confirmed;
  if (already) return "你已经确认过了，正在等对方。确认之前不会扣款。";
  const otherConfirmed = mineIsLow ? thread.high_confirmed : thread.low_confirmed;
  if (!otherConfirmed) {
    await query(
      `update exchange_threads set ${mineIsLow ? "low_confirmed" : "high_confirmed"} = true where id = $1`,
      [threadId],
    );
    return "已确认。等对方也确认，并且双方余额都够时，才会各自扣服务费。";
  }

  const users = await lockUsers(query, [low.owner_id, high.owner_id]);
  const lowUser = users.get(low.owner_id);
  const highUser = users.get(high.owner_id);
  if (!lowUser || !highUser) throw new RuleError("找不到这个用户");
  const lowFee = exchangeFeeCents(low.declared_value_cents);
  const highFee = exchangeFeeCents(high.declared_value_cents);
  if (lowUser.availableCents < lowFee || highUser.availableCents < highFee) {
    throw new RuleError("你或对方的可用余额不够支付交换服务费（各自申报价值的 10%）。这次确认没有生效，也没有扣款。");
  }

  await query(
    `update exchange_threads
     set low_confirmed = true, high_confirmed = true, status = 'completed'
     where id = $1`,
    [threadId],
  );
  await chargeFee(
    query,
    low.owner_id,
    lowUser.availableCents,
    lowFee,
    threadId,
    `交换「${low.title}」与「${high.title}」，服务费 ${formatYuan(lowFee)}（自己申报价值的 10%，四舍五入到分）`,
  );
  await chargeFee(
    query,
    high.owner_id,
    highUser.availableCents,
    highFee,
    threadId,
    `交换「${high.title}」与「${low.title}」，服务费 ${formatYuan(highFee)}（自己申报价值的 10%，四舍五入到分）`,
  );
  await query(`update items set status = 'exchanged' where id = $1 or id = $2`, [low.id, high.id]);
  await query(
    `update exchange_threads
     set status = 'closed'
     where status = 'open'
       and id <> $1
       and (item_low_id in ($2, $3) or item_high_id in ($2, $3))`,
    [threadId, low.id, high.id],
  );
  const myFee = mineIsLow ? lowFee : highFee;
  return `交换完成。已从你的可用余额扣除服务费 ${formatYuan(myFee)}。对方也扣了自己的那一份，没有发货流程。`;
}
