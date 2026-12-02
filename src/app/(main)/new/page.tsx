export const metadata = { title: "发布" };

export default function NewPage() {
  return (
    <div className="stack">
      <div>
        <h1 className="page-title">发布</h1>
        <p className="lede">悬赏会先把赏金托管起来。物品挂出后，要等别人拿自己的东西来换。</p>
      </div>
      <div className="choice-grid">
        <a className="choice" href="/tasks/new">
          <span className="kicker">悬赏</span>
          <strong>请人帮个忙</strong>
          <span>写清楚事情和赏金。赏金立刻从可用余额划入托管，余额不够就发不出去。</span>
        </a>
        <a className="choice" href="/items/new">
          <span className="kicker">互换</span>
          <strong>挂出一件东西</strong>
          <span>标明申报价值，最多写三样你愿意换的东西。双方确认后，各自付自己价值的一成。</span>
        </a>
      </div>
    </div>
  );
}
