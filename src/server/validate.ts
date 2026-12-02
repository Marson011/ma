import { MIN_LISTING_CENTS, parseYuanToCents } from "@/lib/money";
import { RuleError } from "@/server/errors";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function parseUsername(raw: string): string {
  const username = raw.trim();
  if (!/^[\p{L}\p{N}_]{2,16}$/u.test(username)) {
    throw new RuleError("用户名需要 2 到 16 位，可以用中文、字母、数字或下划线");
  }
  return username;
}

export function parsePassword(raw: string): string {
  if (raw.length < 6 || raw.length > 72) {
    throw new RuleError("密码需要 6 到 72 位");
  }
  return raw;
}

export function parseTitle(raw: string): string {
  const title = raw.trim().replace(/\s+/g, " ");
  const length = [...title].length;
  if (length < 2 || length > 40) throw new RuleError("标题需要 2 到 40 个字");
  return title;
}

export function parseDescription(raw: string): string {
  const description = raw.trim();
  if (!description) throw new RuleError("请填写说明");
  if ([...description].length > 1000) throw new RuleError("说明最多 1000 字");
  return description;
}

export function parseMessage(raw: string): string {
  const body = raw.trim();
  if (!body) throw new RuleError("写一点内容再发送");
  if ([...body].length > 500) throw new RuleError("一条消息最多 500 字");
  return body;
}

export function parseWants(values: string[]): string[] {
  const labels: string[] = [];
  for (const value of values) {
    const label = value.trim().replace(/\s+/g, " ");
    if (!label) continue;
    if ([...label].length > 20) throw new RuleError("想换的东西每项最多 20 个字");
    labels.push(label);
  }
  if (labels.length > 3) throw new RuleError("最多填写 3 样想换的东西");
  return labels;
}

export function parseId(raw: string, label = "内容"): string {
  const id = raw.trim().toLowerCase();
  if (!UUID.test(id)) throw new RuleError(`找不到这则${label}`);
  return id;
}

export function isUuid(raw: string): boolean {
  return UUID.test(raw);
}

function parseAmount(raw: string, minimum: number, minimumMessage: string): number {
  const cents = parseYuanToCents(raw);
  if (cents == null) throw new RuleError("金额请填写数字，最多两位小数");
  if (cents < minimum) throw new RuleError(minimumMessage);
  if (cents > 10_000_000) throw new RuleError("单笔金额不能超过 ¥100,000.00");
  return cents;
}

export function parseRewardYuan(raw: string): number {
  return parseAmount(raw, MIN_LISTING_CENTS, "赏金至少为 ¥1.00");
}

export function parseValueYuan(raw: string): number {
  return parseAmount(raw, MIN_LISTING_CENTS, "申报价值至少为 ¥1.00");
}

export function parseWithdrawYuan(raw: string): number {
  return parseAmount(raw, 1, "请填写大于 0 的提现金额");
}
