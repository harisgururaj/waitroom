import { Star } from "lucide-react";
import { STATUS_STYLES, cn, type TokenStatusName } from "@/lib/format";

export function StatusBadge({ status, className }: { status: string; className?: string }) {
  const meta = STATUS_STYLES[status as TokenStatusName] ?? STATUS_STYLES.WAITING;
  return <span className={cn("pill", meta.className, className)}>{meta.label}</span>;
}

export function PriorityBadge({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "pill bg-fuchsia-100 text-fuchsia-700 ring-fuchsia-200 dark:bg-fuchsia-500/15 dark:text-fuchsia-300 dark:ring-fuchsia-500/30",
        className,
      )}
    >
      <Star className="size-3 fill-current" /> Priority
    </span>
  );
}
