import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { Flash } from "@/components/flash";

export const metadata = { title: "注册" };

type Query = { error?: string | string[]; ok?: string | string[] };

export default async function RegisterPage({ searchParams }: { searchParams: Promise<Query> }) {
  if (await currentUser()) redirect("/");
  const flash = await searchParams;
  return (
    <main className="auth">
      <div className="auth-card">
        <div className="auth-brand">
          <svg className="seal" viewBox="0 0 48 48" aria-hidden="true">
            <rect x="2.5" y="2.5" width="43" height="43" rx="13" fill="#1c3f34" />
            <text x="24" y="31" textAnchor="middle" fontSize="18" fontFamily="Noto Serif SC, serif" fill="#f4ecdf">
              手
            </text>
          </svg>
          <span className="brand-name">手头</span>
        </div>
        <h1>注册</h1>
        <p className="lede">新账号带有 100 信用和 ¥100.00 体验金，方便你先把流程走一遍。</p>
        <Flash error={flash.error} ok={flash.ok} />
        <form className="form" action="/api/auth/register" method="post">
          <label className="field">
            用户名
            <input name="username" autoComplete="username" required minLength={2} maxLength={16} />
            <span className="hint">2 到 16 位，中文、字母、数字或下划线。</span>
          </label>
          <label className="field">
            密码
            <input name="password" type="password" autoComplete="new-password" required minLength={6} />
          </label>
          <label className="field">
            再输入一次密码
            <input name="confirm" type="password" autoComplete="new-password" required minLength={6} />
          </label>
          <button className="btn btn-primary btn-block" type="submit">
            注册并进入
          </button>
        </form>
        <p className="alt">
          已经有账号？ <Link href="/login">去登录</Link>
        </p>
      </div>
    </main>
  );
}
