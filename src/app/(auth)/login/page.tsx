import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { Flash } from "@/components/flash";

export const metadata = { title: "登录" };

type Query = { error?: string | string[]; ok?: string | string[] };

export default async function LoginPage({ searchParams }: { searchParams: Promise<Query> }) {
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
        <h1>登录</h1>
        <p className="lede">回来接着看板上的事。</p>
        <Flash error={flash.error} ok={flash.ok} />
        <form className="form" action="/api/auth/login" method="post">
          <label className="field">
            用户名
            <input name="username" autoComplete="username" required maxLength={16} />
          </label>
          <label className="field">
            密码
            <input name="password" type="password" autoComplete="current-password" required minLength={6} />
          </label>
          <button className="btn btn-primary btn-block" type="submit">
            登录
          </button>
        </form>
        <p className="alt">
          还没有账号？ <Link href="/register">注册一个</Link>
        </p>
      </div>
    </main>
  );
}
