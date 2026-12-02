export function Stamp({ status, label }: { status: string; label: string }) {
  return (
    <span className={`stamp ${status}`} data-status={status}>
      {label}
    </span>
  );
}
