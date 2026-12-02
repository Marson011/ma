import Link from "next/link";
import type { User } from "@/lib/auth";
import { Nav } from "@/components/nav";

function Seal() {
  return (
    <svg className="seal" viewBox="0 0 48 48" aria-hidden="true">
      <rect x="2.5" y="2.5" width="43" height="43" rx="13" fill="#1c3f34" />
      <rect x="7" y="7" width="34" height="34" rx="10" fill="none" stroke="#e7d7bc" strokeWidth="1.2" />
      <text x="24" y="31" textAnchor="middle" fontSize="18" fontFamily="Noto Serif SC, Songti SC, serif" fill="#f4ecdf">
        手
      </text>
    </svg>
  );
}

export function Shell({ user, children }: { user: User; children: React.ReactNode }) {
  return (
    <div
      className="app"
      data-username={user.username}
      data-credit={user.credit}
      data-available={user.availableCents}
      data-escrow={user.escrowCents}
    >
      <header className="mast">
        <Link href="/" className="brand">
          <Seal />
          <span className="brand-name">手头</span>
        </Link>
        <Nav variant="desk" />
        <Link href="/me" className="who">
          {user.username}
        </Link>
      </header>
      <main className="app-main">{children}</main>
      <Nav variant="tab" />
    </div>
  );
}
