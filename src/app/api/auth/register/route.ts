import { registerAccount } from "@/server/accounts";
import { cookieOptions, createSession } from "@/lib/auth";
import { field, go, run } from "@/server/http";
import { RuleError } from "@/server/errors";
import { parsePassword, parseUsername } from "@/server/validate";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const form = await request.formData();
  return run(request, "/register", async () => {
    const username = parseUsername(field(form, "username"));
    const password = String(form.get("password") ?? "");
    const confirm = String(form.get("confirm") ?? "");
    if (password !== confirm) throw new RuleError("两次输入的密码不一致");
    parsePassword(password);
    const userId = await registerAccount(username, password);
    const token = await createSession(userId);
    const response = go(request, "/", { ok: "账号已就绪。信用 100，体验金 ¥100.00 已在可用余额里。" });
    response.cookies.set("sid", token, cookieOptions);
    return response;
  });
}
