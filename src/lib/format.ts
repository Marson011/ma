export const LEDGER_LABEL: Record<string, string> = {
  escrow: "托管",
  reward: "报酬",
  fee: "平台服务费",
  exchange_fee: "交换服务费",
  withdrawal: "提现",
};

export const TASK_STATUS: Record<string, string> = {
  open: "招募中",
  accepted: "进行中",
  drop_requested: "待换单",
  completed: "已完成",
  cancelled: "已取消",
};

export const ITEM_STATUS: Record<string, string> = {
  listed: "待交换",
  exchanged: "已换出",
};

export function formatTime(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  return new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(date);
}
