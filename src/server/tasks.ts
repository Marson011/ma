import { randomUUID } from "node:crypto";
import type { Query } from "@/lib/db";
import { formatYuan, splitReward } from "@/lib/money";
import { applyBalance, lockUser, lockUsers } from "@/server/balance";
import { RuleError } from "@/server/errors";
import { insertLedger } from "@/server/ledger";
import { flag, int } from "@/server/num";

type TaskRow = {
  id: string;
  poster_id: string;
  title: string;
  reward_cents: number;
  status: string;
  solver_id: string | null;
  drop_refused: boolean;
  chat_generation: number;
};

async function lockTask(query: Query, id: string): Promise<TaskRow> {
  const rows = await query<TaskRow>(
    `select id, poster_id, title, reward_cents, status, solver_id, drop_refused, chat_generation
     from tasks where id = $1 for update`,
    [id],
  );
  const task = rows[0];
  if (!task) throw new RuleError("找不到这则悬赏");
  return {
    ...task,
    reward_cents: int(task.reward_cents),
    drop_refused: flag(task.drop_refused),
    chat_generation: int(task.chat_generation),
    solver_id: task.solver_id,
  };
}

async function reopen(query: Query, taskId: string): Promise<void> {
  await query(
    `update tasks
     set status = 'open',
         solver_id = null,
         drop_refused = false,
         accepted_at = null,
         chat_generation = chat_generation + 1
     where id = $1`,
    [taskId],
  );
}

export async function createTask(
  query: Query,
  userId: string,
  input: { title: string; description: string; rewardCents: number },
): Promise<string> {
  const user = await lockUser(query, userId);
  if (user.availableCents < input.rewardCents) {
    throw new RuleError("可用余额不足，这笔赏金无法托管。已经托管的金额不能拿来顶。");
  }
  const after = await applyBalance(query, userId, -input.rewardCents, input.rewardCents);
  const id = randomUUID();
  await query(
    `insert into tasks (id, poster_id, title, description, reward_cents, status)
     values ($1, $2, $3, $4, $5, 'open')`,
    [id, userId, input.title, input.description, input.rewardCents],
  );
  await insertLedger(query, {
    userId,
    type: "escrow",
    amountCents: -input.rewardCents,
    availableDelta: -input.rewardCents,
    escrowDelta: input.rewardCents,
    availableAfter: after.availableCents,
    escrowAfter: after.escrowCents,
    refType: "task",
    refId: id,
    note: `发布悬赏「${input.title}」，赏金 ${formatYuan(input.rewardCents)} 进入托管`,
  });
  return id;
}

export async function acceptTask(query: Query, taskId: string, userId: string): Promise<void> {
  const task = await lockTask(query, taskId);
  if (task.poster_id === userId) throw new RuleError("不能接自己发布的悬赏");
  if (task.status !== "open") throw new RuleError("这个悬赏已经被接走了");
  const updated = await query(
    `update tasks
     set status = 'accepted', solver_id = $2, accepted_at = now(), drop_refused = false
     where id = $1 and status = 'open' and poster_id <> $2
     returning id`,
    [taskId, userId],
  );
  if (!updated[0]) throw new RuleError("这个悬赏已经被接走了");
}

export async function postTaskMessage(
  query: Query,
  taskId: string,
  userId: string,
  body: string,
): Promise<void> {
  const task = await lockTask(query, taskId);
  if (task.status === "completed") throw new RuleError("悬赏已完成，不能再发消息");
  if (task.status !== "accepted" && task.status !== "drop_requested") {
    throw new RuleError("还没有接单人，暂时不能发消息");
  }
  if (userId !== task.poster_id && userId !== task.solver_id) {
    throw new RuleError("只有发布人和接单人可以在这里说话");
  }
  await query(
    `insert into task_messages (id, task_id, generation, sender_id, body)
     values ($1, $2, $3, $4, $5)`,
    [randomUUID(), taskId, task.chat_generation, userId, body],
  );
}

export async function completeTask(query: Query, taskId: string, userId: string): Promise<void> {
  const task = await lockTask(query, taskId);
  if (task.poster_id !== userId) throw new RuleError("只有发布人可以确认完成");
  if (task.status !== "accepted" || !task.solver_id) {
    throw new RuleError("现在还不能完成。需要有人接单，并且没有待处理的换单申请。");
  }
  const locked = await lockUsers(query, [task.poster_id, task.solver_id]);
  const poster = locked.get(task.poster_id);
  const solver = locked.get(task.solver_id);
  if (!poster || !solver) throw new RuleError("找不到这个用户");
  if (poster.escrowCents < task.reward_cents) {
    throw new RuleError("托管金额对不上，暂时不能结算");
  }
  const { solverCents, feeCents } = splitReward(task.reward_cents);
  const posterAfter = await applyBalance(query, poster.id, 0, -task.reward_cents);
  const solverAfter = await applyBalance(query, solver.id, solverCents, 0);
  await insertLedger(query, {
    userId: poster.id,
    type: "fee",
    amountCents: -feeCents,
    availableDelta: 0,
    escrowDelta: -task.reward_cents,
    availableAfter: posterAfter.availableCents,
    escrowAfter: posterAfter.escrowCents,
    refType: "task",
    refId: task.id,
    note: `悬赏「${task.title}」完成。平台服务费 ${formatYuan(feeCents)} 从已托管的赏金里列支，不是额外扣款。报酬 ${formatYuan(solverCents)} 付给接单人。`,
  });
  await insertLedger(query, {
    userId: solver.id,
    type: "reward",
    amountCents: solverCents,
    availableDelta: solverCents,
    escrowDelta: 0,
    availableAfter: solverAfter.availableCents,
    escrowAfter: solverAfter.escrowCents,
    refType: "task",
    refId: task.id,
    note: `完成悬赏「${task.title}」，获得报酬 ${formatYuan(solverCents)}（赏金的 90%，按分向下取整）`,
  });
  await query(
    `insert into platform_fees (id, source_type, source_id, assessed_user_id, amount_cents)
     values ($1, 'task', $2, $3, $4)`,
    [randomUUID(), task.id, poster.id, feeCents],
  );
  await query(
    `update tasks set status = 'completed', completed_at = now() where id = $1`,
    [task.id],
  );
}

export async function requestDrop(query: Query, taskId: string, userId: string): Promise<void> {
  const task = await lockTask(query, taskId);
  if (task.solver_id !== userId) throw new RuleError("只有接单人可以申请换单");
  if (task.status !== "accepted") throw new RuleError("现在不能申请换单");
  await query(
    `update tasks set status = 'drop_requested', drop_refused = false where id = $1`,
    [taskId],
  );
}

export async function agreeDrop(query: Query, taskId: string, userId: string): Promise<void> {
  const task = await lockTask(query, taskId);
  if (task.poster_id !== userId) throw new RuleError("只有发布人可以同意换单");
  if (task.status !== "drop_requested") throw new RuleError("没有待处理的换单申请");
  await reopen(query, taskId);
}

export async function refuseDrop(query: Query, taskId: string, userId: string): Promise<void> {
  const task = await lockTask(query, taskId);
  if (task.poster_id !== userId) throw new RuleError("只有发布人可以拒绝换单");
  if (task.status !== "drop_requested") throw new RuleError("没有待处理的换单申请");
  await query(
    `update tasks set status = 'accepted', drop_refused = true where id = $1`,
    [taskId],
  );
}

export async function forceDrop(query: Query, taskId: string, userId: string): Promise<void> {
  const task = await lockTask(query, taskId);
  if (task.solver_id !== userId) throw new RuleError("只有接单人可以退出");
  if (!(task.status === "accepted" && task.drop_refused)) {
    throw new RuleError("需要对方先拒绝换单，才能退出并扣除信用");
  }
  await query(`update users set credit = credit - 10 where id = $1`, [userId]);
  await reopen(query, taskId);
}

export async function cancelTask(query: Query, taskId: string, userId: string): Promise<void> {
  const task = await lockTask(query, taskId);
  if (task.poster_id !== userId) throw new RuleError("只有发布人可以取消");
  if (task.status !== "open") throw new RuleError("已经有人接单，不能取消");
  const poster = await lockUser(query, task.poster_id);
  if (poster.escrowCents < task.reward_cents) {
    throw new RuleError("托管金额对不上，暂时不能退回");
  }
  const after = await applyBalance(query, poster.id, task.reward_cents, -task.reward_cents);
  await insertLedger(query, {
    userId: poster.id,
    type: "escrow",
    amountCents: task.reward_cents,
    availableDelta: task.reward_cents,
    escrowDelta: -task.reward_cents,
    availableAfter: after.availableCents,
    escrowAfter: after.escrowCents,
    refType: "task",
    refId: task.id,
    note: `取消悬赏「${task.title}」，托管 ${formatYuan(task.reward_cents)} 全额退回可用余额`,
  });
  await query(`update tasks set status = 'cancelled' where id = $1`, [task.id]);
}
