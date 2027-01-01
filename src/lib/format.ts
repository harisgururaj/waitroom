/** Client-safe formatting helpers (no server imports). */

export type TokenStatusName = "WAITING" | "CALLED" | "SERVING" | "HOLD" | "SERVED" | "CANCELED" | "SKIPPED";
export type CounterStatusName = "OPEN" | "BREAK" | "CLOSED";
export type CategoryName = "CLINIC" | "COLLEGE" | "CANTEEN" | "SALON" | "OTHER";

export const CATEGORY_LABELS: Record<CategoryName, string> = {
  CLINIC: "Clinic / Hospital",
  COLLEGE: "College Office",
  CANTEEN: "Canteen / Food Court",
  SALON: "Salon / Spa",
  OTHER: "Other Service Desk",
};

export const STATUS_STYLES: Record<TokenStatusName, { label: string; className: string }> = {
  WAITING: { label: "Waiting", className: "bg-sky-100 text-sky-700 ring-sky-200 dark:bg-sky-500/15 dark:text-sky-300 dark:ring-sky-500/30" },
  CALLED: { label: "Called", className: "bg-amber-100 text-amber-800 ring-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/30" },
  SERVING: { label: "Serving", className: "bg-violet-100 text-violet-700 ring-violet-200 dark:bg-violet-500/15 dark:text-violet-300 dark:ring-violet-500/30" },
  HOLD: { label: "On hold", className: "bg-orange-100 text-orange-700 ring-orange-200 dark:bg-orange-500/15 dark:text-orange-300 dark:ring-orange-500/30" },
  SERVED: { label: "Served", className: "bg-emerald-100 text-emerald-700 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30" },
  CANCELED: { label: "Canceled", className: "bg-rose-100 text-rose-700 ring-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:ring-rose-500/30" },
  SKIPPED: { label: "Skipped", className: "bg-slate-200 text-slate-700 ring-slate-300 dark:bg-slate-500/20 dark:text-slate-300 dark:ring-slate-500/30" },
};

export const COUNTER_STYLES: Record<CounterStatusName, { label: string; dot: string; className: string }> = {
  OPEN: { label: "Open", dot: "bg-emerald-500", className: "text-emerald-700 dark:text-emerald-300" },
  BREAK: { label: "On break", dot: "bg-amber-500", className: "text-amber-700 dark:text-amber-300" },
  CLOSED: { label: "Closed", dot: "bg-slate-400", className: "text-slate-500 dark:text-slate-400" },
};

export function formatDuration(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || Number.isNaN(seconds)) return "—";
  const s = Math.max(0, Math.round(seconds));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const rem = s % 60;
  if (m < 60) return rem ? `${m}m ${rem}s` : `${m}m`;
  const h = Math.floor(m / 60);
  const mm = m % 60;
  return mm ? `${h}h ${mm}m` : `${h}h`;
}

export function formatMinutes(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined) return "—";
  const mins = seconds / 60;
  if (mins < 1) return "<1 min";
  return `${mins < 10 ? mins.toFixed(1).replace(/\.0$/, "") : Math.round(mins)} min`;
}

export function formatClock(isoString: string | null | undefined): string {
  if (!isoString) return "—";
  return new Date(isoString).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });
}

export function timeSince(isoString: string | null | undefined, now: number = Date.now()): string {
  if (!isoString) return "—";
  return formatDuration((now - new Date(isoString).getTime()) / 1000);
}

/** "A-014" → "Token A, zero 14" — spoken clearly by speech synthesis. */
export function spokenTokenCode(code: string): string {
  const [prefix = "", digits = ""] = code.split("-");
  const letters = prefix.split("").join(" ");
  const leadingZeros = digits.match(/^0+/)?.[0]?.length ?? 0;
  const rest = digits.slice(leadingZeros);
  const zeros = Array.from({ length: rest ? leadingZeros : Math.max(leadingZeros - 1, 0) }, () => "zero");
  const numberPart = [...zeros, rest || (digits ? "zero" : "")].filter(Boolean).join(" ");
  return `Token ${letters} ${numberPart}`.trim();
}

export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(" ");
}
