function clip(value: string | string[] | undefined): string | undefined {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw) return undefined;
  const text = raw.replace(/\s+/g, " ").trim();
  return text ? text.slice(0, 240) : undefined;
}

export function Flash({
  error,
  ok,
}: {
  error?: string | string[];
  ok?: string | string[];
}) {
  const err = clip(error);
  const good = clip(ok);
  return (
    <>
      {err ? (
        <p className="flash flash-error" role="alert">
          {err}
        </p>
      ) : null}
      {good ? (
        <p className="flash flash-ok" role="status">
          {good}
        </p>
      ) : null}
    </>
  );
}
