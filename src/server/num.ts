export function int(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isSafeInteger(n)) throw new Error("Unexpected non-integer from database");
  return n;
}

export function flag(value: unknown): boolean {
  return value === true || value === "t" || value === "true" || value === 1;
}
