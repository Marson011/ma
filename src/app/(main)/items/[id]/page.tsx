import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { ITEM_STATUS, formatTime } from "@/lib/format";
import { exchangeFeeCents, formatYuan } from "@/lib/money";
import { getItem, type ThreadView } from "@/server/read";
import { Empty } from "@/components/cards";
import { Flash } from "@/components/flash";
import { Stamp } from "@/components/stamp";

type Query = { error?: string | string[]; ok?: string | string[] };

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const item = await getItem(id, "00000000-0000-0000-0000-000000000000");
  return { title: item?.title ?? "物品" };
}

export default async function ItemPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Query>;
}) {
  const { id } = await params;
  const flash = await searchParams;
  const user = await requireUser();
  const item = await getItem(id, user.id);
  if (!item) notFound();

  const isOwner = user.id === item.ownerId;
  const taken = new Set(
    item.threads
      .filter((thread) => thread.status !== "closed")
      .map((thread) => `${thread.low.id}:${thread.high.id}`),
  );
  const offers = item.myOffers.filter((offer) => {
    const key = offer.id < item.id ? `${offer.id}:${item.id}` : `${item.id}:${offer.id}`;
    return !taken.has(key);
  });
  const pageFee = exchangeFeeCents(item.declaredValueCents);

  return (
    <div className="stack">
      <div>
        <Link className="back" href="/">
          返回板上
        </Link>
        <div className="card-top">
          <Stamp status={item.status} label={ITEM_STATUS[item.status] ?? item.status} />
          <span className="meta">{formatTime(item.createdAt)}</span>
        </div>
        <h1 className="page-title" style={{ marginTop: 10 }}>
          {item.title}
        </h1>
        <p className="meta" style={{ marginTop: 6 }}>
          {item.ownerName} 挂出
        </p>
      </div>

      <section className="reward-banner" data-value={item.declaredValueCents} data-fee={pageFee}>
        <span className="kicker">申报价值</span>
        <strong className="num">{formatYuan(item.declaredValueCents)}</strong>
        <span className="hint">
          {item.status === "exchanged"
            ? `已经成交。挂出人付了服务费 ${formatYuan(pageFee)}，对方按自己那件的申报价值另付了 10%。`
            : `成交时，挂出人自己要付服务费 ${formatYuan(pageFee)}。对方按自己那件的申报价值另付 10%。`}
        </span>
      </section>

      <p className="prose">{item.description}</p>
      {item.wants.length > 0 ? (
        <p className="tags">
          {item.wants.map((want, index) => (
            <span key={`${want}-${index}`}>想换 {want}</span>
          ))}
        </p>
      ) : (
        <p className="hint">没有写特别想换的东西，别人仍可以用自己的物品来谈。</p>
      )}

      <Flash error={flash.error} ok={flash.ok} />

      {item.status === "exchanged" ? <p className="callout">这件东西已经换出。</p> : null}

      {item.status === "listed" && !isOwner ? (
        offers.length > 0 ? (
          <form className="form panel" action="/api/items" method="post">
            <input type="hidden" name="intent" value="open_thread" />
            <input type="hidden" name="itemId" value={item.id} />
            <label className="field">
              用我的哪一件来换
              <select name="offerId" required defaultValue="">
                <option value="" disabled>
                  选择一件你挂出的物品
                </option>
                {offers.map((offer) => (
                  <option key={offer.id} value={offer.id}>
                    {offer.title} · 申报 {formatYuan(offer.declaredValueCents)} · 我的服务费{" "}
                    {formatYuan(exchangeFeeCents(offer.declaredValueCents))}
                  </option>
                ))}
              </select>
            </label>
            <p className="hint">先沟通，双方都确认并且余额都够，才会扣款。只是聊天不花钱。</p>
            <button className="btn btn-primary btn-block" type="submit">
              发起沟通
            </button>
          </form>
        ) : item.myOffers.length === 0 ? (
          <Empty
            title="你还没有在架的物品"
            body="互换要拿出自己挂出的东西。先去挂一件，再回来谈。"
            href="/items/new"
            action="发布物品"
          />
        ) : (
          <p className="hint">你在架的物品都已经和这件在谈了。</p>
        )
      ) : null}

      {isOwner && item.threads.length === 0 && item.status === "listed" ? (
        <p className="hint">还没有人来谈。对方需要用自己挂出的物品发起。</p>
      ) : null}

      {item.threads.map((thread) => (
        <ThreadCard key={thread.id} thread={thread} viewerId={user.id} pageItemId={item.id} availableCents={user.availableCents} />
      ))}
    </div>
  );
}

function ThreadCard({
  thread,
  viewerId,
  pageItemId,
  availableCents,
}: {
  thread: ThreadView;
  viewerId: string;
  pageItemId: string;
  availableCents: number;
}) {
  const mine = thread.low.ownerId === viewerId ? thread.low : thread.high;
  const theirs = mine.id === thread.low.id ? thread.high : thread.low;
  const mineIsLow = mine.id === thread.low.id;
  const iConfirmed = mineIsLow ? thread.lowConfirmed : thread.highConfirmed;
  const theyConfirmed = mineIsLow ? thread.highConfirmed : thread.lowConfirmed;
  const myFee = exchangeFeeCents(mine.declaredValueCents);
  const theirFee = exchangeFeeCents(theirs.declaredValueCents);
  const short = myFee > availableCents;

  return (
    <section className="thread-card" data-thread={thread.id} data-thread-status={thread.status}>
      <div>
        <p className="kicker">和 {theirs.ownerName} 谈</p>
        <h2 className="section-title" style={{ fontSize: 20 }}>
          {mine.title} 换 {theirs.title}
        </h2>
        <p className="hint">
          你的服务费 {formatYuan(myFee)} · 对方的服务费 {formatYuan(theirFee)}（从对方自己的余额扣）
        </p>
      </div>

      {thread.status === "completed" ? (
        <p className="callout">交换已完成。服务费已从各自的可用余额扣除，没有发货。</p>
      ) : null}
      {thread.status === "closed" ? <p className="callout">其中一件已经和别人换掉了，这段沟通关闭，没有扣款。</p> : null}

      {thread.messages.length === 0 ? (
        <p className="hint">还没有消息。</p>
      ) : (
        <div className="thread">
          {thread.messages.map((message) => (
            <article key={message.id} className={message.senderId === viewerId ? "msg mine" : "msg"}>
              <p>{message.body}</p>
              <time dateTime={new Date(message.createdAt).toISOString()}>
                {message.senderName} · {formatTime(message.createdAt)}
              </time>
            </article>
          ))}
        </div>
      )}

      {thread.status === "open" ? (
        <>
          <form className="form composer" action="/api/items" method="post">
            <input type="hidden" name="intent" value="message" />
            <input type="hidden" name="itemId" value={pageItemId} />
            <input type="hidden" name="threadId" value={thread.id} />
            <label className="field">
              给 {theirs.ownerName}
              <textarea name="body" required maxLength={500} placeholder="聊聊成色或怎么交接" />
            </label>
            <button className="btn btn-ghost btn-block" type="submit">
              发送
            </button>
          </form>
          {iConfirmed ? (
            <p className="callout">你已确认，等对方。现在还没扣款。</p>
          ) : (
            <form className="form" action="/api/items" method="post">
              <input type="hidden" name="intent" value="confirm" />
              <input type="hidden" name="itemId" value={pageItemId} />
              <input type="hidden" name="threadId" value={thread.id} />
              {theyConfirmed ? (
                <p className="hint">对方已确认。你再确认时，若双方余额都够，会立刻各自扣服务费。</p>
              ) : (
                <p className="hint">你先确认不会扣款。等对方也确认，才会一起结算。</p>
              )}
              {short ? (
                <p className="field-error">
                  你的可用余额不够支付 {formatYuan(myFee)}。现在确认会失败，不会扣款。
                </p>
              ) : null}
              <button className="btn btn-primary btn-block" type="submit">
                确认交换
              </button>
            </form>
          )}
        </>
      ) : null}
    </section>
  );
}
