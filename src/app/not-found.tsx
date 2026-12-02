import Link from "next/link";

export default function NotFound() {
  return (
    <main className="missing">
      <h1>这页不在板上</h1>
      <p className="hint">可能已经撤下，或者地址写错了。</p>
      <Link className="btn btn-primary" href="/">
        回首页
      </Link>
    </main>
  );
}
