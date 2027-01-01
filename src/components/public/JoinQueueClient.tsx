"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Clock, Coffee, Loader2, PauseCircle, Sparkles, Ticket, Users } from "lucide-react";
import type { PublicQueueSnapshot } from "@/lib/snapshots";
import { CATEGORY_LABELS, cn, type CategoryName } from "@/lib/format";
import { api, errorMessage } from "@/lib/api-client";
import { unlockAudio } from "@/lib/sound";
import { usePolling } from "@/hooks/usePolling";
import { Logo } from "@/components/Logo";
import { ThemeToggle } from "@/components/ThemeToggle";

export function JoinQueueClient({ initialSnapshot }: { initialSnapshot: PublicQueueSnapshot }) {
  const router = useRouter();
  const poll = usePolling<PublicQueueSnapshot>(
    `/api/public/queues/${initialSnapshot.workspace.slug}/${initialSnapshot.queue.slug}`,
    3000,
    initialSnapshot,
  );
  const snap = poll.data ?? initialSnapshot;

  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [isPriority, setIsPriority] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    void unlockAudio();
    try {
      const res = await api<{ id: string; code: string }>("/api/public/tokens", {
        body: {
          workspaceSlug: snap.workspace.slug,
          queueSlug: snap.queue.slug,
          customerName: customerName.trim() || null,
          customerPhone: customerPhone.trim() || null,
          isPriority,
        },
      });
      router.push(`/t/${res.id}`);
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  };

  const allCountersClosed =
    snap.counters.length > 0 && snap.openCounters === 0 && snap.breakCounters === 0;
  const allCountersOnBreak =
    snap.counters.length > 0 && snap.openCounters === 0 && snap.breakCounters > 0;

  return (
    <div className="flex min-h-dvh flex-col bg-slate-50 dark:bg-slate-950">
      <header className="flex h-14 items-center justify-between px-4 sm:px-6">
        <Logo />
        <ThemeToggle />
      </header>

      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-6">
        <div className="card overflow-hidden">
          {/* Header Banner */}
          <div className="bg-gradient-to-br from-indigo-600 to-violet-600 px-6 py-6 text-white">
            <span className="inline-block rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-semibold tracking-wider uppercase">
              {CATEGORY_LABELS[snap.workspace.category as CategoryName] ?? snap.workspace.category}
            </span>
            <h1 className="mt-2 text-2xl font-extrabold tracking-tight">{snap.workspace.name}</h1>
            <p className="mt-0.5 text-sm font-medium text-indigo-100">{snap.queue.name}</p>
            {snap.workspace.description && (
              <p className="mt-2 text-xs text-indigo-100/80">{snap.workspace.description}</p>
            )}
          </div>

          {/* Live Stats Strip */}
          <div className="grid grid-cols-3 divide-x divide-slate-200 border-b border-slate-200 bg-slate-50/70 text-center dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900/70">
            <div className="px-2 py-3.5">
              <div className="flex items-center justify-center gap-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                <Users className="size-3.5 text-sky-500" /> Waiting
              </div>
              <p className="mt-1 text-xl font-extrabold">{snap.waitingCount}</p>
            </div>
            <div className="px-2 py-3.5">
              <div className="flex items-center justify-center gap-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                <Clock className="size-3.5 text-amber-500" /> Est. Wait
              </div>
              <p className="mt-1 text-xl font-extrabold">
                {snap.estWaitMins > 0 ? `~${snap.estWaitMins}m` : "Now"}
              </p>
            </div>
            <div className="px-2 py-3.5">
              <div className="flex items-center justify-center gap-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                <Sparkles className="size-3.5 text-emerald-500" /> Desks
              </div>
              <p className="mt-1 text-xl font-extrabold">{snap.openCounters}</p>
            </div>
          </div>

          {/* Live Counter Status Banner / Compact Counter Dots */}
          {snap.counters.length > 0 && (
            <div className="border-b border-slate-200 px-5 py-3 dark:border-slate-800">
              {allCountersClosed ? (
                <div className="flex items-center gap-2.5 rounded-xl bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700 ring-1 ring-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:ring-rose-500/30">
                  <AlertTriangle className="size-4 shrink-0" />
                  <span>All counters are currently closed</span>
                </div>
              ) : allCountersOnBreak ? (
                <div className="flex items-center gap-2.5 rounded-xl bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-800 ring-1 ring-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/30">
                  <Coffee className="size-4 shrink-0" />
                  <span>Counter is temporarily on break — you can still join and wait</span>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  {snap.counters.map((c) => (
                    <span
                      key={c.id}
                      className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                      <span
                        className={cn(
                          "size-2 rounded-full",
                          c.status === "OPEN"
                            ? "bg-emerald-500"
                            : c.status === "BREAK"
                              ? "bg-amber-500"
                              : "bg-rose-500",
                        )}
                      />
                      <span>{c.name}</span>
                      <span className="text-[10px] font-medium opacity-70">
                        {c.status === "OPEN" ? "Open" : c.status === "BREAK" ? "Break" : "Closed"}
                      </span>
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Now Serving */}
          {snap.nowServing && (
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-3 text-xs dark:border-slate-800">
              <span className="font-semibold text-slate-500 dark:text-slate-400">Now Serving</span>
              <span className="font-mono text-sm font-black text-indigo-600 dark:text-indigo-400">
                {snap.nowServing.code} · {snap.nowServing.counterName}
              </span>
            </div>
          )}

          {/* Join Form */}
          <div className="p-6">
            {!snap.queue.isActive ? (
              <div className="rounded-2xl bg-amber-50 p-5 text-center ring-1 ring-amber-200 dark:bg-amber-500/10 dark:ring-amber-500/30">
                <PauseCircle className="mx-auto size-8 text-amber-500" />
                <h2 className="mt-2 text-base font-bold text-amber-900 dark:text-amber-200">
                  Queue is currently paused
                </h2>
                <p className="mt-1 text-xs text-amber-800/80 dark:text-amber-300/80">
                  New tokens are temporarily closed. Please check back shortly or speak to the front desk.
                </p>
              </div>
            ) : (
              <form onSubmit={submit} className="space-y-4">
                {error && (
                  <div className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700 ring-1 ring-rose-200 dark:bg-rose-500/10 dark:text-rose-300 dark:ring-rose-500/30">
                    {error}
                  </div>
                )}

                <div>
                  <label htmlFor="customerName" className="label">
                    Your name <span className="font-normal text-slate-400">(optional)</span>
                  </label>
                  <input
                    id="customerName"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="e.g. Priya Nair"
                    className="input"
                  />
                </div>

                <div>
                  <label htmlFor="customerPhone" className="label">
                    Phone number <span className="font-normal text-slate-400">(optional)</span>
                  </label>
                  <input
                    id="customerPhone"
                    type="tel"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="input"
                  />
                </div>

                <label className="flex cursor-pointer items-center gap-3 rounded-xl bg-slate-50 px-3.5 py-3 text-sm ring-1 ring-slate-200/80 dark:bg-slate-800/50 dark:ring-slate-700/80">
                  <input
                    type="checkbox"
                    checked={isPriority}
                    onChange={(e) => setIsPriority(e.target.checked)}
                    className="size-4 rounded accent-indigo-600"
                  />
                  <div>
                    <p className="font-semibold text-slate-800 dark:text-slate-200">Senior / Priority</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      For senior citizens, medical urgency, or accessibility needs
                    </p>
                  </div>
                </label>

                <button
                  type="submit"
                  disabled={busy || allCountersClosed}
                  className="btn btn-primary btn-lg w-full"
                >
                  {busy ? <Loader2 className="size-5 animate-spin" /> : <Ticket className="size-5" />}
                  {allCountersClosed
                    ? "All Counters Closed"
                    : busy
                      ? "Issuing your token…"
                      : "Get Digital Token"}
                </button>
              </form>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
