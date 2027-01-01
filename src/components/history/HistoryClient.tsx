"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  BarChart3,
  Calendar,
  Download,
  Loader2,
  Play,
  Search,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { DaySummary } from "@/lib/stats";
import { cn, formatClock, formatDuration, formatMinutes } from "@/lib/format";
import { api, errorMessage } from "@/lib/api-client";
import { PriorityBadge, StatusBadge } from "@/components/ui/StatusBadge";
import { useToast } from "@/components/ui/Toaster";

export type HistoryTokenItem = {
  id: string;
  number: number;
  code: string;
  customerName: string | null;
  customerPhone: string | null;
  isPriority: boolean;
  status: string;
  counterName: string | null;
  issuedAt: string | null;
  calledAt: string | null;
  completedAt: string | null;
  waitSeconds: number | null;
  serviceSeconds: number | null;
};

type HistoryPayload = {
  filter: { date: string; status: string; q: string };
  summary: DaySummary;
  tokens: HistoryTokenItem[];
};

const STATUS_PILLS = ["ALL", "SERVED", "CANCELED", "SKIPPED", "WAITING", "HOLD"] as const;

export function HistoryClient({
  queue,
  initialData,
}: {
  queue: { id: string; name: string; prefix: string; workspaceName: string };
  initialData: HistoryPayload;
}) {
  const toast = useToast();
  const [date, setDate] = useState(initialData.filter.date);
  const [status, setStatus] = useState(initialData.filter.status);
  const [q, setQ] = useState(initialData.filter.q);
  const [data, setData] = useState<HistoryPayload>(initialData);
  const [loading, setLoading] = useState(false);

  const load = useCallback(
    async (nextDate: string, nextStatus: string, nextQ: string) => {
      setLoading(true);
      try {
        const params = new URLSearchParams({ date: nextDate, status: nextStatus, q: nextQ });
        const res = await api<HistoryPayload>(`/api/admin/queues/${queue.id}/history?${params.toString()}`);
        setData(res);
      } catch (err) {
        toast.error(errorMessage(err));
      } finally {
        setLoading(false);
      }
    },
    [queue.id, toast],
  );

  useEffect(() => {
    const t = window.setTimeout(() => {
      if (date === data.filter.date && status === data.filter.status && q === data.filter.q) return;
      void load(date, status, q);
    }, 220);
    return () => window.clearTimeout(t);
  }, [date, status, q, data.filter.date, data.filter.status, data.filter.q, load]);

  const exportUrl = `/api/admin/queues/${queue.id}/history/export?${new URLSearchParams({
    date,
    status,
    q,
  }).toString()}`;

  // Show active hours (or 8 AM – 8 PM by default) so the bar chart looks focused.
  const activeHours = data.summary.hourly.filter((h) => h.issued > 0);
  const minH = activeHours.length ? Math.max(0, Math.min(8, activeHours[0]!.hour)) : 8;
  const maxH = activeHours.length ? Math.min(23, Math.max(20, activeHours[activeHours.length - 1]!.hour)) : 20;
  const chartData = data.summary.hourly.slice(minH, maxH + 1);

  const s = data.summary;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-indigo-600 dark:text-slate-400 dark:hover:text-indigo-400"
          >
            <ArrowLeft className="size-3.5" /> Back to Dashboard
          </Link>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight">
            {queue.name} · Daily Token History
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">{queue.workspaceName}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link href={`/dashboard/queues/${queue.id}/desk`} className="btn btn-secondary btn-sm">
            <Play className="size-3.5" /> Staff Desk
          </Link>
          <a href={exportUrl} download className="btn btn-primary btn-sm">
            <Download className="size-3.5" /> Export CSV
          </a>
        </div>
      </div>

      {/* Filters */}
      <div className="card flex flex-col gap-4 p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Calendar className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            <input
              type="date"
              value={date}
              onChange={(e) => e.target.value && setDate(e.target.value)}
              className="input w-auto pl-9 text-sm"
              aria-label="Service date"
            />
          </div>
          <div className="relative min-w-[220px] flex-1 sm:flex-initial">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search code, name, phone…"
              className="input pl-9 text-sm"
            />
          </div>
          {loading && <Loader2 className="size-4 animate-spin text-indigo-500" />}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {STATUS_PILLS.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatus(st)}
              className={cn(
                "rounded-full px-3 py-1 text-xs font-semibold transition",
                status === st
                  ? "bg-indigo-600 text-white shadow-sm"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700",
              )}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {/* Summary Bar */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <SummaryStat label="Total Issued" value={String(s.total)} />
        <SummaryStat label="Served" value={String(s.served)} tone="emerald" />
        <SummaryStat label="Canceled" value={String(s.canceled)} tone="rose" />
        <SummaryStat label="Skipped" value={String(s.skipped)} />
        <SummaryStat label="Avg Wait" value={formatMinutes(s.avgWaitSeconds)} />
        <SummaryStat label="Avg Service" value={formatMinutes(s.avgServiceSeconds)} />
      </div>

      {/* Peak-Hour Bar Chart */}
      <section className="card p-5">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BarChart3 className="size-4 text-indigo-500" />
            <h2 className="text-sm font-bold">Hourly Token Volume ({date})</h2>
          </div>
          <span className="text-xs text-slate-400">Issued vs Served by hour</span>
        </div>
        <div className="h-60 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#94a3b8" }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#94a3b8" }} />
              <Tooltip
                contentStyle={{
                  borderRadius: 12,
                  border: "1px solid rgba(148,163,184,0.25)",
                  backgroundColor: "rgba(15,23,42,0.92)",
                  color: "#f8fafc",
                  fontSize: 12,
                }}
              />
              <Bar dataKey="issued" name="Issued" fill="#6366f1" radius={[6, 6, 0, 0]} />
              <Bar dataKey="served" name="Served" fill="#10b981" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Token History Table */}
      <section className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-500 uppercase dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-400">
              <tr>
                <th className="px-4 py-3">Token #</th>
                <th className="px-4 py-3">Name / Phone</th>
                <th className="px-4 py-3">Priority</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Counter</th>
                <th className="px-4 py-3">Issued At</th>
                <th className="px-4 py-3">Wait Time</th>
                <th className="px-4 py-3">Service Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.tokens.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                    No tokens match the selected date and filters.
                  </td>
                </tr>
              ) : (
                data.tokens.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3 font-mono font-bold">{t.code}</td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-800 dark:text-slate-200">
                        {t.customerName || <span className="text-slate-400">Anonymous</span>}
                      </p>
                      {t.customerPhone && <p className="font-mono text-xs text-slate-500">{t.customerPhone}</p>}
                    </td>
                    <td className="px-4 py-3">{t.isPriority ? <PriorityBadge /> : <span className="text-slate-400">—</span>}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={t.status} />
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{t.counterName ?? "—"}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600 dark:text-slate-300">
                      {formatClock(t.issuedAt)}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs">{formatDuration(t.waitSeconds)}</td>
                    <td className="px-4 py-3 font-mono text-xs">{formatDuration(t.serviceSeconds)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function SummaryStat({ label, value, tone }: { label: string; value: string; tone?: "emerald" | "rose" }) {
  return (
    <div className="card px-4 py-3">
      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</p>
      <p
        className={cn(
          "mt-1 text-xl font-extrabold",
          tone === "emerald" && "text-emerald-600 dark:text-emerald-400",
          tone === "rose" && "text-rose-600 dark:text-rose-400",
        )}
      >
        {value}
      </p>
    </div>
  );
}
