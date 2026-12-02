import { withTransaction } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { field, run } from "@/server/http";
import { RuleError } from "@/server/errors";
import { confirmExchange, createItem, openThread, postExchangeMessage } from "@/server/items";
import { parseDescription, parseId, parseMessage, parseTitle, parseValueYuan, parseWants } from "@/server/validate";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const user = await requireUser();
  const form = await request.formData();
  const intent = field(form, "intent");
  const itemIdRaw = field(form, "itemId");
  const fallback = intent === "create" || !itemIdRaw ? "/items/new" : `/items/${itemIdRaw}`;
  return run(request, fallback, async () => {
    if (intent === "create") {
      const title = parseTitle(field(form, "title"));
      const description = parseDescription(field(form, "description"));
      const declaredValueCents = parseValueYuan(field(form, "value"));
      const wants = parseWants(form.getAll("want").map((value) => String(value)));
      const id = await withTransaction((query) =>
        createItem(query, user.id, { title, description, declaredValueCents, wants }),
      );
      return { to: `/items/${id}`, ok: "已挂出。对方要用自己的物品来换，双方确认后才扣服务费。" };
    }
    const itemId = parseId(itemIdRaw, "物品");
    if (intent === "open_thread") {
      const offerId = parseId(field(form, "offerId"), "物品");
      await withTransaction((query) => openThread(query, user.id, itemId, offerId));
      return { to: `/items/${itemId}`, ok: "已发起沟通。只是聊天不会扣款。" };
    }
    const threadId = parseId(field(form, "threadId"), "沟通");
    if (intent === "message") {
      const body = parseMessage(String(form.get("body") ?? ""));
      await withTransaction((query) => postExchangeMessage(query, threadId, user.id, body));
      return { to: `/items/${itemId}` };
    }
    if (intent === "confirm") {
      const ok = await withTransaction((query) => confirmExchange(query, user.id, threadId));
      return { to: `/items/${itemId}`, ok };
    }
    throw new RuleError("这个操作不存在");
  });
}
