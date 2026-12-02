import { withTransaction } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { field, run } from "@/server/http";
import { RuleError } from "@/server/errors";
import {
  acceptTask,
  agreeDrop,
  cancelTask,
  completeTask,
  createTask,
  forceDrop,
  postTaskMessage,
  refuseDrop,
  requestDrop,
} from "@/server/tasks";
import { parseDescription, parseId, parseMessage, parseRewardYuan, parseTitle } from "@/server/validate";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const user = await requireUser();
  const form = await request.formData();
  const intent = field(form, "intent");
  const taskIdRaw = field(form, "taskId");
  const fallback = intent === "create" || !taskIdRaw ? "/tasks/new" : `/tasks/${taskIdRaw}`;
  return run(request, fallback, async () => {
    if (intent === "create") {
      const title = parseTitle(field(form, "title"));
      const description = parseDescription(field(form, "description"));
      const rewardCents = parseRewardYuan(field(form, "reward"));
      const id = await withTransaction((query) =>
        createTask(query, user.id, { title, description, rewardCents }),
      );
      return { to: `/tasks/${id}`, ok: "已发布。赏金已从可用余额划入托管。" };
    }
    const taskId = parseId(taskIdRaw, "悬赏");
    const back = { to: `/tasks/${taskId}` };
    if (intent === "accept") {
      await withTransaction((query) => acceptTask(query, taskId, user.id));
      return { ...back, ok: "你接下了这则悬赏。可以和发布人在下面沟通。" };
    }
    if (intent === "message") {
      const body = parseMessage(String(form.get("body") ?? ""));
      await withTransaction((query) => postTaskMessage(query, taskId, user.id, body));
      return back;
    }
    if (intent === "complete") {
      await withTransaction((query) => completeTask(query, taskId, user.id));
      return { ...back, ok: "已完成。接单人拿到赏金的 90%，10% 记为平台服务费，没有付给任何用户。" };
    }
    if (intent === "request_drop") {
      await withTransaction((query) => requestDrop(query, taskId, user.id));
      return { ...back, ok: "已申请换单。对方还没处理之前，信用不会变。" };
    }
    if (intent === "agree_drop") {
      await withTransaction((query) => agreeDrop(query, taskId, user.id));
      return { ...back, ok: "已同意换单。悬赏重新开放，托管和信用都没变。" };
    }
    if (intent === "refuse_drop") {
      await withTransaction((query) => refuseDrop(query, taskId, user.id));
      return { ...back, ok: "已拒绝换单。如果对方仍要退出，会扣 10 信用。" };
    }
    if (intent === "force_drop") {
      await withTransaction((query) => forceDrop(query, taskId, user.id));
      return { ...back, ok: "已退出。信用减少 10，悬赏重新开放，托管保持不动。" };
    }
    if (intent === "cancel") {
      await withTransaction((query) => cancelTask(query, taskId, user.id));
      return { ...back, ok: "已取消。托管赏金已全额退回可用余额。" };
    }
    throw new RuleError("这个操作不存在");
  });
}
