"use client";

import { useState } from "react";
import { exchangeFeeCents, formatYuan, parseYuanToCents } from "@/lib/money";

export function MoneyField({
  name,
  label,
  mode,
  availableCents,
}: {
  name: string;
  label: string;
  mode: "escrow" | "withdraw" | "value";
  availableCents?: number;
}) {
  const [raw, setRaw] = useState("");
  const cents = parseYuanToCents(raw);
  const minimum = mode === "withdraw" ? 1 : 100;
  const invalid = raw.trim() !== "" && cents == null;
  const tooSmall = cents != null && cents < minimum;
  const overBalance =
    mode !== "value" && availableCents != null && cents != null && cents > availableCents;
  const fee = mode === "value" && cents != null && cents >= minimum ? exchangeFeeCents(cents) : null;
  const feeOver = fee != null && availableCents != null && fee > availableCents;

  return (
    <label className="field">
      <span>{label}</span>
      <input
        name={name}
        inputMode="decimal"
        autoComplete="off"
        placeholder={mode === "withdraw" ? "0.00" : "1.00"}
        required
        value={raw}
        onChange={(event) => setRaw(event.target.value)}
      />
      {mode === "escrow" && availableCents != null ? (
        <span className="hint">当前可用 {formatYuan(availableCents)}。赏金会立刻划入托管，托管中的钱不能再拿来发。</span>
      ) : null}
      {mode === "withdraw" && availableCents != null ? (
        <span className="hint">最多可提 {formatYuan(availableCents)}。托管中的赏金不能提现。</span>
      ) : null}
      {mode === "value" ? (
        <span className="hint">
          {fee != null
            ? `若成交，你的服务费是 ${formatYuan(fee)}，从可用余额扣，不是从对方那里收。`
            : "成交时你要支付申报价值的 10%，从自己的可用余额扣。"}
        </span>
      ) : null}
      {invalid ? <span className="field-error">请填写数字，最多两位小数。</span> : null}
      {tooSmall ? <span className="field-error">至少为 {formatYuan(minimum)}。</span> : null}
      {overBalance ? (
        <span className="field-error">超出可用余额。托管中的金额不能用来补这笔。</span>
      ) : null}
      {feeOver ? (
        <span className="field-error">按这个价值，服务费已经超过你的可用余额。可以先挂出，但确认交换时会失败，也不会扣款。</span>
      ) : null}
    </label>
  );
}
