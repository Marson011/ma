/** Amounts are integer 分.
 * Task reward: solver gets floor(reward * 90 / 100); the remainder is the platform fee,
 * so the two parts add up to the escrowed reward.
 * Exchange fee: each side pays round-half-up of 10% of their own declared value.
 */

export const STARTING_CREDIT = 100;
export const STARTING_CENTS = 10_000;
export const MIN_LISTING_CENTS = 100;

export function parseYuanToCents(input: string): number | null {
  const text = input.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return null;
  const [whole, frac = ""] = text.split(".");
  const cents = Number(whole) * 100 + Number((frac + "00").slice(0, 2));
  if (!Number.isSafeInteger(cents)) return null;
  return cents;
}

export function splitReward(rewardCents: number): { solverCents: number; feeCents: number } {
  const solverCents = Math.floor((rewardCents * 90) / 100);
  return { solverCents, feeCents: rewardCents - solverCents };
}

export function exchangeFeeCents(declaredValueCents: number): number {
  return Math.round((declaredValueCents * 10) / 100);
}

export function formatYuan(cents: number): string {
  const abs = Math.abs(Math.trunc(cents));
  const whole = Math.floor(abs / 100);
  const frac = String(abs % 100).padStart(2, "0");
  return `¥${whole.toLocaleString("zh-CN")}.${frac}`;
}

export function formatSignedYuan(cents: number): string {
  const body = formatYuan(cents);
  if (cents > 0) return `+${body}`;
  if (cents < 0) return `−${body}`;
  return body;
}
