import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { formatYuan } from "@/lib/money";
import { getProfile } from "@/server/read";
import { Empty, ItemLink, TaskLink } from "@/components/cards";

export const metadata = { title: "我的" };

export default async function MePage() {
  const user = await requireUser();
  const profile = await getProfile(user.id);
  return (
    <div className="stack">
      <h1 className="page-title">我的</h1>
      <section className="credit-plate" data-credit={user.credit}>
        <p className="kicker">信用</p>
        <strong className="num">{user.credit}</strong>
        <p>从 100 分起。聊天、申请换单、对方同意，都不动信用。只有对方拒绝之后你仍要退出，才会扣 10 分。</p>
      </section>
      <Link className="wallet-link" href="/wallet">
        <span>
          钱包
          <span className="hint"> 托管 {formatYuan(user.escrowCents)}</span>
        </span>
        <strong className="num">{formatYuan(user.availableCents)}</strong>
      </Link>
      <section className="section">
        <h2 className="section-title">我发布的</h2>
        {profile.posted.length === 0 ? (
          <Empty title="还没有发布悬赏" body="有事要托出去，就从这里开始。" href="/tasks/new" action="发布悬赏" />
        ) : (
          profile.posted.map((task) => <TaskLink key={task.id} task={task} />)
        )}
      </section>
      <section className="section">
        <h2 className="section-title">我接的</h2>
        {profile.solving.length === 0 ? (
          <Empty title="还没有接悬赏" body="看板上招募中的事，都可以接。不能接自己发的。" href="/" action="去看板" />
        ) : (
          profile.solving.map((task) => <TaskLink key={task.id} task={task} />)
        )}
      </section>
      <section className="section">
        <h2 className="section-title">我挂出的</h2>
        {profile.items.length === 0 ? (
          <Empty title="还没有挂物品" body="互换要用双方各自挂出的东西。" href="/items/new" action="发布物品" />
        ) : (
          profile.items.map((item) => <ItemLink key={item.id} item={item} />)
        )}
      </section>
      <form action="/api/auth/logout" method="post">
        <button className="btn btn-ghost btn-block" type="submit">
          退出登录
        </button>
      </form>
    </div>
  );
}
