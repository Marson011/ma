import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { Flash } from "@/components/flash";
import { MoneyField } from "@/components/money-field";

export const metadata = { title: "发布物品" };

type Query = { error?: string | string[]; ok?: string | string[] };

export default async function NewItemPage({ searchParams }: { searchParams: Promise<Query> }) {
  const user = await requireUser();
  const flash = await searchParams;
  return (
    <div className="stack">
      <div>
        <Link className="back" href="/new">
          返回发布
        </Link>
        <h1 className="page-title">发布物品</h1>
        <p className="lede">对方要用自己挂出的物品来换。双方都确认，并且各自付得起申报价值的 10%，才会成交。不够就整笔失败，不扣款。没有发货。</p>
      </div>
      <Flash error={flash.error} ok={flash.ok} />
      <form className="form" action="/api/items" method="post">
        <input type="hidden" name="intent" value="create" />
        <label className="field">
          标题
          <input name="title" required minLength={2} maxLength={40} placeholder="比如：一本旧画册" />
        </label>
        <label className="field">
          说明
          <textarea name="description" required maxLength={1000} placeholder="成色、尺寸，或者你在意的地方" />
        </label>
        <MoneyField name="value" label="申报价值（元）" mode="value" availableCents={user.availableCents} />
        <fieldset className="form">
          <legend className="kicker">想换到的东西，最多三样，可以留空</legend>
          <label className="field">
            第一样
            <input name="want" maxLength={20} />
          </label>
          <label className="field">
            第二样
            <input name="want" maxLength={20} />
          </label>
          <label className="field">
            第三样
            <input name="want" maxLength={20} />
          </label>
        </fieldset>
        <button className="btn btn-primary btn-block" type="submit">
          挂出去
        </button>
      </form>
    </div>
  );
}
