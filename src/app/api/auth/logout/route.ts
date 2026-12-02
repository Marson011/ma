import { cookies } from "next/headers";
import { cookieOptions, destroySession } from "@/lib/auth";
import { go } from "@/server/http";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const jar = await cookies();
  const token = jar.get("sid")?.value;
  if (token) await destroySession(token);
  const response = go(request, "/login");
  response.cookies.set("sid", "", { ...cookieOptions, maxAge: 0 });
  return response;
}
