import { requireUser } from "@/lib/auth";
import { formatYuan } from "@/lib/money";
import { getHome } from "@/server/read";
import { Empty, ItemLink, TaskLink } from "@/components/cards";
import { Flash } from "@/components/flash";

type Query = { error?: string | string[]; ok?: string | string[] };

export default async function HomePage({ searchParams }: { searchParams: Promise<Query> }) {
  const user = await requireUser();
  const flash = await searchParams;
  const { tasks, items } = await getHome();
  return (
    <>
      <h1 className="hello">你好，{user.username}</h1>
      <p className="stats">
        信用 <strong className="num">{user.credit}</strong>
        <span> · 可用 </span>
        <strong className="num">{formatYuan(user.availableCents)}</strong>
      </p>
      <div className="board-wrap">
        <input className="board-radio" type="radio" name="board" id="show-tasks" defaultChecked />
        <input className="board-radio" type="radio" name="board" id="show-items" />
        <div className="stack" style={{ marginTop: 16 }}>
          <Flash error={flash.error} ok={flash.ok} />
        </div>
        <div className="switch" role="tablist" aria-label="看板上的两类">
          <label htmlFor="show-tasks">悬赏</label>
          <label htmlFor="show-items">互换</label>
        </div>
        <div className="board">
          <section className="col col-tasks">
            <h2 className="section-title col-head">悬赏</h2>
            {tasks.length === 0 ? (
              <Empty
                title="还没有悬赏"
                body="有事需要别人搭把手，就先发一条。赏金会先放进托管。"
                href="/tasks/new"
                action="发布悬赏"
              />
            ) : (
              tasks.map((task) => <TaskLink key={task.id} task={task} />)
            )}
          </section>
          <section className="col col-items">
            <h2 className="section-title col-head">互换</h2>
            {items.length === 0 ? (
              <Empty
                title="还没有人挂东西"
                body="挂出时写上申报价值，以及你愿意换到的东西。双方确认后才付服务费。"
                href="/items/new"
                action="发布物品"
              />
            ) : (
              items.map((item) => <ItemLink key={item.id} item={item} />)
            )}
          </section>
        </div>
      </div>
    </>
  );
}
