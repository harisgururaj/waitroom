import { getAppTimeZone, hourInZone } from "./time";

export type StatRow = {
  status: string;
  waitSeconds: number | null;
  serviceSeconds: number | null;
  issuedAt: Date;
};

export type HourBucket = { hour: number; label: string; issued: number; served: number };

export type DaySummary = {
  total: number;
  waiting: number;
  inProgress: number;
  hold: number;
  served: number;
  canceled: number;
  skipped: number;
  avgWaitSeconds: number | null;
  avgServiceSeconds: number | null;
  hourly: HourBucket[];
};

function avg(values: number[]): number | null {
  if (!values.length) return null;
  return Math.round(values.reduce((a, b) => a + b, 0) / values.length);
}

export function hourLabel(hour: number) {
  const suffix = hour < 12 ? "AM" : "PM";
  const h = hour % 12 === 0 ? 12 : hour % 12;
  return `${h} ${suffix}`;
}

export function summarizeTokens(rows: StatRow[], timeZone: string = getAppTimeZone()): DaySummary {
  const hourly: HourBucket[] = Array.from({ length: 24 }, (_, hour) => ({ hour, label: hourLabel(hour), issued: 0, served: 0 }));
  const summary: DaySummary = {
    total: rows.length,
    waiting: 0,
    inProgress: 0,
    hold: 0,
    served: 0,
    canceled: 0,
    skipped: 0,
    avgWaitSeconds: null,
    avgServiceSeconds: null,
    hourly,
  };
  const waits: number[] = [];
  const services: number[] = [];
  for (const row of rows) {
    switch (row.status) {
      case "WAITING":
        summary.waiting++;
        break;
      case "CALLED":
      case "SERVING":
        summary.inProgress++;
        break;
      case "HOLD":
        summary.hold++;
        break;
      case "SERVED":
        summary.served++;
        break;
      case "CANCELED":
        summary.canceled++;
        break;
      case "SKIPPED":
        summary.skipped++;
        break;
    }
    if (row.waitSeconds != null) waits.push(row.waitSeconds);
    if (row.status === "SERVED" && row.serviceSeconds != null) services.push(row.serviceSeconds);
    const bucket = hourly[hourInZone(row.issuedAt, timeZone)];
    if (bucket) {
      bucket.issued++;
      if (row.status === "SERVED") bucket.served++;
    }
  }
  summary.avgWaitSeconds = avg(waits);
  summary.avgServiceSeconds = avg(services);
  return summary;
}
