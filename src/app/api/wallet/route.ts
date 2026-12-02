import { withTransaction } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { field, run } from "@/server/http";
import { parseWithdrawYuan } from "@/server/validate";
import { requestWithdrawal } from "@/server/wallet";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const user = await requireUser();
  const form = await request.formData();
  return run(request, "/wallet", async () => {
    const amountCents = parseWithdrawYuan(field(form, "amount"));
    await withTransaction((query) => requestWithdrawal(query, user.id, amountCents));
    return { to: "/wallet", ok: "提现已记下，状态是「已提交」。没有实际打款。" };
  });
}
