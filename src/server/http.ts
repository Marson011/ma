import { NextResponse } from "next/server";
import { isCheck, RuleError } from "@/server/errors";

export function field(form: FormData, name: string): string {
  return String(form.get(name) ?? "").trim();
}

export function go(request: Request, path: string, flash?: { error?: string; ok?: string }) {
  const url = new URL(path, request.url);
  if (flash?.error) url.searchParams.set("error", flash.error);
  if (flash?.ok) url.searchParams.set("ok", flash.ok);
  return NextResponse.redirect(url, 303);
}

export async function run(
  request: Request,
  fallback: string,
  fn: () => Promise<{ to: string; ok?: string } | NextResponse>,
) {
  try {
    const done = await fn();
    if (done instanceof NextResponse) return done;
    return go(request, done.to, done.ok ? { ok: done.ok } : undefined);
  } catch (error) {
    if (error instanceof RuleError) return go(request, fallback, { error: error.message });
    if (isCheck(error)) {
      return go(request, fallback, { error: "余额不足，这次操作已取消，没有扣款。" });
    }
    throw error;
  }
}
