import { requireUser } from "@/lib/auth";
import { LEDGER_LABEL, formatTime } from "@/lib/format";
import { formatSignedYuan, formatYuan } from "@/lib/money";
import { getWallet } from "@/server/read";
import { Flash } from "@/components/flash";
import { MoneyField } from "@/components/money-field";

export const metadata = { title: "钱包" };

type Query = { error?: string | string[]; ok?: string | string[] };

export default async function WalletPage({ searchParams }: { searchParams: Promise<Query> }) {
  const user = await requireUser();
  const flash = await searchParams;
  const wallet = await getWallet(user.id);
  return (
    <div className="stack">
      <h1 className="page-title">钱包</h1>
      <section className="wallet-hero" data-available={user.availableCents} data-escrow={user.escrowCents}>
        <p className="kicker">可用余额</p>
        <p className="figure num">{formatYuan(user.availableCents)}</p>
        <div className="pair">
          <div>
            <p className="kicker">托管中</p>
            <p className="num">{formatYuan(user.escrowCents)}</p>
          </div>
          <div>
            <p className="kicker">体验金起点</p>
            <p className="num">¥100.00</p>
          </div>
        </div>
      </section>
      <p className="hint">
        可用余额用来发悬赏、付交换服务费和提现。托管是已经锁定的赏金，完成前不能拿去别的用途。取消还没人接的悬赏，托管会全额退回。
      </p>
      <Flash error={flash.error} ok={flash.ok} />
      <form className="form" action="/api/wallet" method="post">
        <MoneyField name="amount" label="提现金额（元）" mode="withdraw" availableCents={user.availableCents} />
        <button className="btn btn-primary btn-block" type="submit">
          提交提现
        </button>
        <p className="hint">提交后只记一笔「已提交」，不会打到银行卡。</p>
      </form>
      <section className="section">
        <h2 className="section-title">流水</h2>
        {wallet.entries.length === 0 ? (
          <p className="hint">还没有流水。体验金 ¥100.00 已经算在可用余额里，不单列一条。</p>
        ) : (
          <ul className="ledger">
            {wallet.entries.map((entry) => (
              <li key={entry.id} data-type={entry.entryType} data-amount={entry.amountCents}>
                <span>
                  {LEDGER_LABEL[entry.entryType] ?? entry.entryType}
                  <time> · {formatTime(entry.createdAt)}</time>
                </span>
                <span className={`amount num ${entry.amountCents < 0 ? "minus" : "plus"}`}>
                  {formatSignedYuan(entry.amountCents)}
                </span>
                <span className="note">{entry.note}</span>
                <span className="subnum">
                  此后可用 {formatYuan(entry.availableAfter)} · 托管 {formatYuan(entry.escrowAfter)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="section">
        <h2 className="section-title">提现记录</h2>
        {wallet.withdrawals.length === 0 ? (
          <p className="hint">还没有提现申请。</p>
        ) : (
          <ul className="plain-list">
            {wallet.withdrawals.map((row) => (
              <li key={row.id} data-status={row.status} data-amount={row.amountCents}>
                <div className="row-between">
                  <strong className="num">{formatYuan(row.amountCents)}</strong>
                  <span className="stamp accepted">{row.status}</span>
                </div>
                <p className="hint">{formatTime(row.createdAt)}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
