import { authenticate } from "@/server/accounts";
import { cookieOptions, createSession } from "@/lib/auth";
import { field, go, run } from "@/server/http";
import { parsePassword, parseUsername } from "@/server/validate";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const form = await request.formData();
  return run(request, "/login", async () => {
    const username = parseUsername(field(form, "username"));
    const password = parsePassword(String(form.get("password") ?? ""));
    const userId = await authenticate(username, password);
    const token = await createSession(userId);
    const response = go(request, "/");
    response.cookies.set("sid", token, cookieOptions);
    return response;
  });
}
