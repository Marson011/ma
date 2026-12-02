export class RuleError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RuleError";
  }
}

export function isUnique(error: unknown): boolean {
  return codeOf(error) === "23505";
}

export function isCheck(error: unknown): boolean {
  return codeOf(error) === "23514";
}

function codeOf(error: unknown): string | undefined {
  if (typeof error === "object" && error !== null && "code" in error) {
    const code = (error as { code?: unknown }).code;
    return typeof code === "string" ? code : undefined;
  }
  return undefined;
}
