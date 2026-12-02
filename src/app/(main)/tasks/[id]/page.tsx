import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { TASK_STATUS, formatTime } from "@/lib/format";
import { formatYuan, splitReward } from "@/lib/money";
import { getTask } from "@/server/read";
import { Flash } from "@/components/flash";
import { Stamp } from "@/components/stamp";

type Query = { error?: string | string[]; ok?: string | string[] };

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const task = await getTask(id);
  return { title: task?.title ?? "悬赏" };
}

export default async function TaskPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Query>;
}) {
  const { id } = await params;
  const flash = await searchParams;
  const user = await requireUser();
  const task = await getTask(id);
  if (!task) notFound();

  const isPoster = user.id === task.posterId;
  const isSolver = user.id === task.solverId;
  const split = splitReward(task.rewardCents);
  const inThread = isPoster || isSolver;
  const chatting = task.status === "accepted" || task.status === "drop_requested";

  return (
    <div className="stack">
      <div>
        <Link className="back" href="/">
          返回板上
        </Link>
        <div className="card-top">
          <Stamp status={task.status} label={TASK_STATUS[task.status] ?? task.status} />
          <span className="meta">{formatTime(task.createdAt)}</span>
        </div>
        <h1 className="page-title" style={{ marginTop: 10 }}>
          {task.title}
        </h1>
        <p className="meta" style={{ marginTop: 6 }}>
          发布人 {task.posterName}
          {task.solverName ? ` · 接单人 ${task.solverName}` : ""}
        </p>
      </div>

      <section
        className="reward-banner"
        data-reward={task.rewardCents}
        data-solver-share={split.solverCents}
        data-fee={split.feeCents}
      >
        <span className="kicker">赏金</span>
        <strong className="num">{formatYuan(task.rewardCents)}</strong>
        <span className="hint">
          {task.status === "cancelled"
            ? "已取消，这笔托管已全额退回。"
            : task.status === "completed"
              ? `已结清。接单人获得 ${formatYuan(split.solverCents)}，平台服务费 ${formatYuan(split.feeCents)}，没有付给任何用户。`
              : "已从发布人的可用余额划入托管。完成前别人不能动这笔钱。"}
        </span>
      </section>

      <p className="prose">{task.description}</p>
      <Flash error={flash.error} ok={flash.ok} />

      {task.status === "open" && !isPoster ? (
        <form action="/api/tasks" method="post">
          <input type="hidden" name="intent" value="accept" />
          <input type="hidden" name="taskId" value={task.id} />
          <button className="btn btn-primary btn-block" type="submit">
            我来做
          </button>
        </form>
      ) : null}

      {task.status === "open" && isPoster ? (
        <form className="panel" action="/api/tasks" method="post">
          <input type="hidden" name="intent" value="cancel" />
          <input type="hidden" name="taskId" value={task.id} />
          <p className="hint">还没有人接。取消后赏金全额退回可用余额。</p>
          <button className="btn btn-ghost btn-block" type="submit">
            取消悬赏
          </button>
        </form>
      ) : null}

      {task.status === "accepted" && !isPoster && !isSolver ? (
        <p className="callout">这则悬赏已经有人接了，不能再接。</p>
      ) : null}

      {task.status === "drop_requested" && !isPoster && !isSolver ? (
        <p className="callout">换单还在处理，其他人不能接。</p>
      ) : null}

      {task.status === "accepted" && isPoster ? (
        <form className="panel" action="/api/tasks" method="post">
          <input type="hidden" name="intent" value="complete" />
          <input type="hidden" name="taskId" value={task.id} />
          {task.dropRefused ? (
            <p className="hint">你已经拒绝换单。对方若仍要退出，会扣 10 信用。你也可以现在确认完成。</p>
          ) : null}
          <p className="hint">
            确认后，接单人获得 {formatYuan(split.solverCents)}，平台服务费 {formatYuan(split.feeCents)}。
            你的可用余额不会再扣一次，扣的是已经托管的赏金。
          </p>
          <button className="btn btn-primary btn-block" type="submit">
            确认完成
          </button>
        </form>
      ) : null}

      {task.status === "accepted" && isSolver ? (
        <div className="stack">
          <form action="/api/tasks" method="post">
            <input type="hidden" name="intent" value="request_drop" />
            <input type="hidden" name="taskId" value={task.id} />
            <button className="btn btn-ghost btn-block" type="submit">
              {task.dropRefused ? "再次申请换单" : "申请换单"}
            </button>
          </form>
          {task.dropRefused ? (
            <aside className="callout warn">
              <p>对方已经拒绝换单。如果你现在退出，信用会减少 10，悬赏重新开放，托管的赏金保持不动。</p>
              <form action="/api/tasks" method="post" style={{ marginTop: 10 }}>
                <input type="hidden" name="intent" value="force_drop" />
                <input type="hidden" name="taskId" value={task.id} />
                <button className="btn btn-danger btn-block" type="submit">
                  仍要退出
                </button>
              </form>
            </aside>
          ) : (
            <p className="hint">申请之后，要等发布人同意或拒绝。只是聊天不会改变信用。</p>
          )}
        </div>
      ) : null}

      {task.status === "drop_requested" && isPoster ? (
        <section className="panel">
          <p>接单人希望退出。同意后悬赏重新开放，托管和信用都不变。拒绝后，对方仍可退出，但会扣 10 信用。</p>
          <div className="row-actions">
            <form action="/api/tasks" method="post">
              <input type="hidden" name="intent" value="agree_drop" />
              <input type="hidden" name="taskId" value={task.id} />
              <button className="btn btn-primary" type="submit">
                同意换单
              </button>
            </form>
            <form action="/api/tasks" method="post">
              <input type="hidden" name="intent" value="refuse_drop" />
              <input type="hidden" name="taskId" value={task.id} />
              <button className="btn btn-ghost" type="submit">
                拒绝换单
              </button>
            </form>
          </div>
        </section>
      ) : null}

      {task.status === "drop_requested" && isSolver ? (
        <p className="callout">已申请换单，等发布人处理。这段时间只是沟通的话，信用不会变。</p>
      ) : null}

      {task.status === "open" ? <p className="hint">有人接单之后，发布人和接单人可以在这里沟通。</p> : null}

      {inThread && (chatting || task.status === "completed") ? (
        <section className="thread-block">
          <h2 className="section-title">沟通</h2>
          {task.messages.length === 0 ? (
            <p className="hint">还没有消息。聊天本身不会改变信用或余额。</p>
          ) : (
            <div className="thread">
              {task.messages.map((message) => (
                <article key={message.id} className={message.senderId === user.id ? "msg mine" : "msg"}>
                  <p>{message.body}</p>
                  <time dateTime={new Date(message.createdAt).toISOString()}>
                    {message.senderName} · {formatTime(message.createdAt)}
                  </time>
                </article>
              ))}
            </div>
          )}
          {chatting ? (
            <form className="form composer" action="/api/tasks" method="post">
              <input type="hidden" name="intent" value="message" />
              <input type="hidden" name="taskId" value={task.id} />
              <label className="field">
                给{isPoster ? "接单人" : "发布人"}
                <textarea name="body" required maxLength={500} placeholder="说清楚进展就好" />
              </label>
              <button className="btn btn-primary btn-block" type="submit">
                发送
              </button>
            </form>
          ) : (
            <p className="hint">已完成，对话留在这里，不能再发。</p>
          )}
        </section>
      ) : null}
    </div>
  );
}
