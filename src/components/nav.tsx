"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  { href: "/", label: "首页" },
  { href: "/new", label: "发布" },
  { href: "/wallet", label: "钱包" },
  { href: "/me", label: "我的" },
];

function current(href: string, path: string): boolean {
  if (href === "/") {
    return path === "/" || /^\/tasks\/[^/]+$/.test(path) || /^\/items\/[^/]+$/.test(path);
  }
  if (href === "/new") return path === "/new" || path === "/tasks/new" || path === "/items/new";
  return path === href;
}

export function Nav({ variant }: { variant: "desk" | "tab" }) {
  const path = usePathname();
  return (
    <nav className={variant === "tab" ? "tabbar" : "desk-nav"} aria-label={variant === "tab" ? "主导航" : "页眉导航"}>
      {links.map((link) => (
        <Link key={link.href} href={link.href} aria-current={current(link.href, path) ? "page" : undefined}>
          {link.label}
        </Link>
      ))}
    </nav>
  );
}
