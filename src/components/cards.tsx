import Link from "next/link";
import { ITEM_STATUS, TASK_STATUS, formatTime } from "@/lib/format";
import { formatYuan } from "@/lib/money";
import type { ItemCard, TaskCard } from "@/server/read";
import { Stamp } from "@/components/stamp";

export function TaskLink({ task }: { task: TaskCard }) {
  return (
    <Link href={`/tasks/${task.id}`} className="card">
      <div className="card-top">
        <Stamp status={task.status} label={TASK_STATUS[task.status] ?? task.status} />
        <strong className="price num">{formatYuan(task.rewardCents)}</strong>
      </div>
      <h3>{task.title}</h3>
      <p className="clamp">{task.description}</p>
      <p className="meta">
        {task.posterName} 发布
        {task.solverName ? ` · ${task.solverName} 接单` : ""}
        <span> · {formatTime(task.createdAt)}</span>
      </p>
    </Link>
  );
}

export function ItemLink({ item }: { item: ItemCard }) {
  return (
    <Link href={`/items/${item.id}`} className="card">
      <div className="card-top">
        <Stamp status={item.status} label={ITEM_STATUS[item.status] ?? item.status} />
        <span className="price price-quiet num">
          <span>申报</span>
          {formatYuan(item.declaredValueCents)}
        </span>
      </div>
      <h3>{item.title}</h3>
      <p className="clamp">{item.description}</p>
      {item.wants.length > 0 ? (
        <p className="tags">
          {item.wants.map((want, index) => (
            <span key={`${want}-${index}`}>想换 {want}</span>
          ))}
        </p>
      ) : null}
      <p className="meta">
        {item.ownerName} · {formatTime(item.createdAt)}
      </p>
    </Link>
  );
}

export function Empty({
  title,
  body,
  href,
  action,
}: {
  title: string;
  body: string;
  href?: string;
  action?: string;
}) {
  return (
    <div className="empty">
      <span className="empty-mark" aria-hidden="true" />
      <p className="empty-title">{title}</p>
      <p>{body}</p>
      {href && action ? (
        <Link className="btn btn-primary" href={href}>
          {action}
        </Link>
      ) : null}
    </div>
  );
}
