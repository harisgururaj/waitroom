/**
 * Timezone-aware helpers. The "service date" is the business day (YYYY-MM-DD) in the
 * app timezone and is what drives the daily token-number reset.
 */

export function getAppTimeZone(): string {
  const configured = process.env.APP_TIMEZONE;
  if (configured) {
    try {
      new Intl.DateTimeFormat("en-US", { timeZone: configured });
      return configured;
    } catch {
      console.warn(`[waitroom] Invalid APP_TIMEZONE "${configured}", falling back to server timezone.`);
    }
  }
  return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
}

function zonedParts(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? "00";
  return {
    year: get("year"),
    month: get("month"),
    day: get("day"),
    hour: String(Number(get("hour")) % 24).padStart(2, "0"),
    minute: get("minute"),
    second: get("second"),
  };
}

export function toServiceDate(date: Date = new Date(), timeZone: string = getAppTimeZone()): string {
  const p = zonedParts(date, timeZone);
  return `${p.year}-${p.month}-${p.day}`;
}

export function todayServiceDate(): string {
  return toServiceDate(new Date());
}

export function hourInZone(date: Date, timeZone: string = getAppTimeZone()): number {
  return Number(zonedParts(date, timeZone).hour);
}

export function formatDateTimeInZone(date: Date | null | undefined, timeZone: string = getAppTimeZone()): string {
  if (!date) return "";
  const p = zonedParts(date, timeZone);
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}:${p.second}`;
}

export function formatTimeInZone(date: Date | null | undefined, timeZone: string = getAppTimeZone()): string {
  if (!date) return "";
  const p = zonedParts(date, timeZone);
  return `${p.hour}:${p.minute}:${p.second}`;
}

const SERVICE_DATE_RE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

export function isValidServiceDate(value: string): boolean {
  if (!SERVICE_DATE_RE.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function secondsBetween(from: Date, to: Date): number {
  return Math.max(0, Math.round((to.getTime() - from.getTime()) / 1000));
}

export function iso(date: Date | null | undefined): string | null {
  return date ? date.toISOString() : null;
}
