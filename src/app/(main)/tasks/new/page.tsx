import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { Flash } from "@/components/flash";
import { MoneyField } from "@/components/money-field";

export const metadata = { title: "发布悬赏" };

type Query = { error?: string | string[]; ok?: string | string[] };

export default async function NewTaskPage({ searchParams }: { searchParams: Promise<Query> }) {
  const user = await requireUser();
  const flash = await searchParams;
  return (
    <div className="stack">
      <div>
        <Link className="back" href="/new">
          返回发布
        </Link>
        <h1 className="page-title">发布悬赏</h1>
        <p className="lede">赏金马上托管。有人完成后，对方拿 90%，10% 记为平台服务费，不付给任何用户。还没人接的时候可以取消，全额退回。</p>
      </div>
      <Flash error={flash.error} ok={flash.ok} />
      <form className="form" action="/api/tasks" method="post">
        <input type="hidden" name="intent" value="create" />
        <label className="field">
          标题
          <input name="title" required minLength={2} maxLength={40} placeholder="比如：帮忙取一份文件" />
        </label>
        <label className="field">
          说明
          <textarea name="description" required maxLength={1000} placeholder="时间、地点、做到什么程度算完成" />
        </label>
        <MoneyField name="reward" label="赏金（元）" mode="escrow" availableCents={user.availableCents} />
        <button className="btn btn-primary btn-block" type="submit">
          发布并托管
        </button>
      </form>
    </div>
  );
}
