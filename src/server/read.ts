import "server-only";
import { sql } from "@/lib/db";
import { flag, int } from "@/server/num";
import { isUuid } from "@/server/validate";

export type TaskCard = {
  id: string;
  title: string;
  description: string;
  rewardCents: number;
  status: string;
  createdAt: string | Date;
  posterName: string;
  solverName: string | null;
};

export type ItemCard = {
  id: string;
  title: string;
  description: string;
  declaredValueCents: number;
  status: string;
  createdAt: string | Date;
  ownerName: string;
  wants: string[];
};

export type TaskMessage = {
  id: string;
  body: string;
  createdAt: string | Date;
  senderId: string;
  senderName: string;
};

export type TaskDetail = TaskCard & {
  posterId: string;
  solverId: string | null;
  dropRefused: boolean;
  messages: TaskMessage[];
};

export type LedgerEntry = {
  id: string;
  entryType: string;
  amountCents: number;
  availableAfter: number;
  escrowAfter: number;
  note: string;
  createdAt: string | Date;
};

export type WithdrawalRow = {
  id: string;
  amountCents: number;
  status: string;
  createdAt: string | Date;
};

export type ItemSide = {
  id: string;
  title: string;
  declaredValueCents: number;
  ownerId: string;
  ownerName: string;
  status: string;
};

export type ExchangeMessage = {
  id: string;
  body: string;
  createdAt: string | Date;
  senderId: string;
  senderName: string;
};

export type ThreadView = {
  id: string;
  status: string;
  lowConfirmed: boolean;
  highConfirmed: boolean;
  low: ItemSide;
  high: ItemSide;
  messages: ExchangeMessage[];
};

export type ItemDetail = ItemCard & {
  ownerId: string;
  threads: ThreadView[];
  myOffers: { id: string; title: string; declaredValueCents: number }[];
};

function when(value: unknown): string | Date {
  if (value instanceof Date || typeof value === "string") return value;
  return String(value ?? "");
}

function mapTask(row: Record<string, unknown>): TaskCard {
  return {
    id: String(row.id),
    title: String(row.title),
    description: String(row.description),
    rewardCents: int(row.reward_cents),
    status: String(row.status),
    createdAt: when(row.created_at),
    posterName: String(row.poster_name),
    solverName: row.solver_name == null ? null : String(row.solver_name),
  };
}

const taskSelect = `
  select t.id, t.title, t.description, t.reward_cents, t.status, t.created_at,
         p.username as poster_name, s.username as solver_name
  from tasks t
  join users p on p.id = t.poster_id
  left join users s on s.id = t.solver_id
`;

export async function getHome(): Promise<{ tasks: TaskCard[]; items: ItemCard[] }> {
  const taskRows = await sql(
    `${taskSelect}
     where t.status in ('open', 'accepted', 'drop_requested')
     order by case t.status when 'open' then 0 else 1 end, t.created_at desc
     limit 100`,
  );
  const itemRows = await sql(
    `select i.id, i.title, i.description, i.declared_value_cents, i.status, i.created_at,
            u.username as owner_name, w.position, w.label
     from items i
     join users u on u.id = i.owner_id
     left join item_wants w on w.item_id = i.id
     where i.id in (
       select id from items where status = 'listed' order by created_at desc limit 100
     )
     order by i.created_at desc, w.position asc`,
  );
  return { tasks: taskRows.map(mapTask), items: foldItems(itemRows) };
}

export async function getTask(id: string): Promise<TaskDetail | null> {
  if (!isUuid(id)) return null;
  const rows = await sql(
    `select t.id, t.title, t.description, t.reward_cents, t.status, t.created_at,
            t.poster_id, t.solver_id, t.drop_refused, t.chat_generation,
            p.username as poster_name, s.username as solver_name
     from tasks t
     join users p on p.id = t.poster_id
     left join users s on s.id = t.solver_id
     where t.id = $1`,
    [id],
  );
  const row = rows[0];
  if (!row) return null;
  const generation = int(row.chat_generation);
  const messages = await sql(
    `select m.id, m.body, m.created_at, m.sender_id, u.username as sender_name
     from task_messages m
     join users u on u.id = m.sender_id
     where m.task_id = $1 and m.generation = $2
     order by m.created_at asc`,
    [id, generation],
  );
  return {
    ...mapTask(row),
    posterId: String(row.poster_id),
    solverId: row.solver_id == null ? null : String(row.solver_id),
    dropRefused: flag(row.drop_refused),
    messages: messages.map((message) => ({
      id: String(message.id),
      body: String(message.body),
      createdAt: when(message.created_at),
      senderId: String(message.sender_id),
      senderName: String(message.sender_name),
    })),
  };
}

export async function getProfile(userId: string): Promise<{
  posted: TaskCard[];
  solving: TaskCard[];
  items: ItemCard[];
}> {
  const posted = await sql(
    `${taskSelect} where t.poster_id = $1 order by t.created_at desc limit 50`,
    [userId],
  );
  const solving = await sql(
    `${taskSelect} where t.solver_id = $1 order by t.created_at desc limit 50`,
    [userId],
  );
  const itemRows = await sql(
    `select i.id, i.title, i.description, i.declared_value_cents, i.status, i.created_at,
            u.username as owner_name, w.position, w.label
     from items i
     join users u on u.id = i.owner_id
     left join item_wants w on w.item_id = i.id
     where i.owner_id = $1
     order by i.created_at desc, w.position asc`,
    [userId],
  );
  return {
    posted: posted.map(mapTask),
    solving: solving.map(mapTask),
    items: foldItems(itemRows),
  };
}

export async function getWallet(userId: string): Promise<{
  entries: LedgerEntry[];
  withdrawals: WithdrawalRow[];
}> {
  const entries = await sql(
    `select id, entry_type, amount_cents, available_after, escrow_after, note, created_at
     from ledger where user_id = $1
     order by created_at desc
     limit 100`,
    [userId],
  );
  const withdrawals = await sql(
    `select id, amount_cents, status, created_at
     from withdrawals where user_id = $1
     order by created_at desc`,
    [userId],
  );
  return {
    entries: entries.map((row) => ({
      id: String(row.id),
      entryType: String(row.entry_type),
      amountCents: int(row.amount_cents),
      availableAfter: int(row.available_after),
      escrowAfter: int(row.escrow_after),
      note: String(row.note),
      createdAt: when(row.created_at),
    })),
    withdrawals: withdrawals.map((row) => ({
      id: String(row.id),
      amountCents: int(row.amount_cents),
      status: String(row.status),
      createdAt: when(row.created_at),
    })),
  };
}

export async function getItem(id: string, viewerId: string): Promise<ItemDetail | null> {
  if (!isUuid(id)) return null;
  const rows = await sql(
    `select i.id, i.title, i.description, i.declared_value_cents, i.status, i.created_at,
            i.owner_id, u.username as owner_name
     from items i
     join users u on u.id = i.owner_id
     where i.id = $1`,
    [id],
  );
  const row = rows[0];
  if (!row) return null;
  const wantRows = await sql(
    `select label from item_wants where item_id = $1 order by position asc`,
    [id],
  );
  const threads = await sql(
    `select t.id, t.item_low_id, t.item_high_id, t.low_confirmed, t.high_confirmed, t.status
     from exchange_threads t
     join items a on a.id = t.item_low_id
     join items b on b.id = t.item_high_id
     where (t.item_low_id = $1 or t.item_high_id = $1)
       and (a.owner_id = $2 or b.owner_id = $2)
     order by t.created_at asc`,
    [id, viewerId],
  );
  const sideIds = [...new Set(threads.flatMap((thread) => [String(thread.item_low_id), String(thread.item_high_id)]))];
  const sides = new Map<string, ItemSide>();
  if (sideIds.length > 0) {
    const sideRows = await sql(
      `select i.id, i.title, i.declared_value_cents, i.owner_id, i.status, u.username as owner_name
       from items i
       join users u on u.id = i.owner_id
       where i.id in (${sideIds.map((_, index) => `$${index + 1}`).join(", ")})`,
      sideIds,
    );
    for (const side of sideRows) {
      sides.set(String(side.id), {
        id: String(side.id),
        title: String(side.title),
        declaredValueCents: int(side.declared_value_cents),
        ownerId: String(side.owner_id),
        ownerName: String(side.owner_name),
        status: String(side.status),
      });
    }
  }
  const threadIds = threads.map((thread) => String(thread.id));
  const messageRows = threadIds.length
    ? await sql(
        `select m.id, m.thread_id, m.body, m.created_at, m.sender_id, u.username as sender_name
         from exchange_messages m
         join users u on u.id = m.sender_id
         where m.thread_id in (${threadIds.map((_, index) => `$${index + 1}`).join(", ")})
         order by m.created_at asc`,
        threadIds,
      )
    : [];
  const messagesByThread = new Map<string, ExchangeMessage[]>();
  for (const message of messageRows) {
    const bucket = messagesByThread.get(String(message.thread_id)) ?? [];
    bucket.push({
      id: String(message.id),
      body: String(message.body),
      createdAt: when(message.created_at),
      senderId: String(message.sender_id),
      senderName: String(message.sender_name),
    });
    messagesByThread.set(String(message.thread_id), bucket);
  }
  const myOffers = await sql(
    `select id, title, declared_value_cents
     from items
     where owner_id = $1 and status = 'listed' and id <> $2
     order by created_at desc`,
    [viewerId, id],
  );
  const threadViews: ThreadView[] = [];
  for (const thread of threads) {
    const low = sides.get(String(thread.item_low_id));
    const high = sides.get(String(thread.item_high_id));
    if (!low || !high) continue;
    threadViews.push({
      id: String(thread.id),
      status: String(thread.status),
      lowConfirmed: flag(thread.low_confirmed),
      highConfirmed: flag(thread.high_confirmed),
      low,
      high,
      messages: messagesByThread.get(String(thread.id)) ?? [],
    });
  }
  return {
    id: String(row.id),
    title: String(row.title),
    description: String(row.description),
    declaredValueCents: int(row.declared_value_cents),
    status: String(row.status),
    createdAt: when(row.created_at),
    ownerName: String(row.owner_name),
    ownerId: String(row.owner_id),
    wants: wantRows.map((want) => String(want.label)),
    threads: threadViews,
    myOffers: myOffers.map((offer) => ({
      id: String(offer.id),
      title: String(offer.title),
      declaredValueCents: int(offer.declared_value_cents),
    })),
  };
}

function foldItems(rows: Record<string, unknown>[]): ItemCard[] {
  const map = new Map<string, ItemCard>();
  for (const row of rows) {
    const id = String(row.id);
    let card = map.get(id);
    if (!card) {
      card = {
        id,
        title: String(row.title),
        description: String(row.description),
        declaredValueCents: int(row.declared_value_cents),
        status: String(row.status),
        createdAt: when(row.created_at),
        ownerName: String(row.owner_name),
        wants: [],
      };
      map.set(id, card);
    }
    if (row.label != null && String(row.label) !== "") card.wants.push(String(row.label));
  }
  return [...map.values()];
}
