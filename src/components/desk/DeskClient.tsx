"use client";

import { memo, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import {
  ArrowLeft,
  BellRing,
  CheckCircle2,
  ExternalLink,
  History,
  Loader2,
  Monitor,
  MoreHorizontal,
  PauseCircle,
  Play,
  QrCode,
  RotateCcw,
  ScanLine,
  SkipForward,
  UserCheck,
  UserPlus,
  XCircle,
} from "lucide-react";
import type { DeskSnapshot, DeskToken } from "@/lib/snapshots";
import {
  COUNTER_STYLES,
  cn,
  formatClock,
  formatMinutes,
  timeSince,
  type CounterStatusName,
} from "@/lib/format";
import { api, errorMessage } from "@/lib/api-client";
import { useNow, usePolling } from "@/hooks/usePolling";
import { Modal } from "@/components/ui/Modal";
import { PriorityBadge, StatusBadge } from "@/components/ui/StatusBadge";
import { useToast } from "@/components/ui/Toaster";
import { ScannerModal } from "@/components/desk/ScannerModal";

const COUNTER_STATES: CounterStatusName[] = ["OPEN", "BREAK", "CLOSED"];

export function DeskClient({ initialSnapshot }: { initialSnapshot: DeskSnapshot }) {
  const toast = useToast();
  const poll = usePolling<DeskSnapshot>(`/api/admin/queues/${initialSnapshot.queue.id}/desk`, 2500, initialSnapshot);
  const snap = poll.data ?? initialSnapshot;
  const now = useNow(1000);

  const [selectedCounterId, setSelectedCounterId] = useState<string>(snap.counters[0]?.id ?? "");
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [walkInOpen, setWalkInOpen] = useState(false);

  const closeScanner = useCallback(() => setScannerOpen(false), []);
  const closeWalkIn = useCallback(() => setWalkInOpen(false), []);

  // Keep selected counter valid if counters change
  useEffect(() => {
    if (!snap.counters.some((c) => c.id === selectedCounterId)) {
      setSelectedCounterId(snap.counters[0]?.id ?? "");
    }
  }, [snap.counters, selectedCounterId]);

  const activeCounter = snap.counters.find((c) => c.id === selectedCounterId) ?? snap.counters[0] ?? null;
  const activeToken = activeCounter?.activeToken ?? null;

  const runAction = useCallback(
    async (action: string, payload: Record<string, unknown>) => {
      setBusyAction(action);
      try {
        const res = await api<{ message: string }>(`/api/admin/queues/${snap.queue.id}/actions`, {
          body: { action, ...payload },
        });
        toast.success(res.message);
        await poll.refresh();
      } catch (err) {
        toast.error(errorMessage(err));
      } finally {
        setBusyAction(null);
      }
    },
    [snap.queue.id, poll, toast],
  );

  const setCounterStatus = async (status: CounterStatusName) => {
    if (!activeCounter) return;
    try {
      await api(`/api/admin/counters/${activeCounter.id}`, { method: "PATCH", body: { status } });
      toast.info(`${activeCounter.name} set to ${status}`);
      await poll.refresh();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  // Keyboard shortcuts: N = Next, R = Recall, S = Served, H = Hold
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (document.querySelector("[data-modal-open]")) return;
      if (!activeCounter || busyAction) return;

      const key = e.key.toLowerCase();
      if (key === "n") {
        e.preventDefault();
        void runAction("next", { counterId: activeCounter.id });
      } else if (key === "r" && activeToken) {
        e.preventDefault();
        void runAction("recall", { counterId: activeCounter.id });
      } else if (key === "s" && activeToken) {
        e.preventDefault();
        void runAction("serve", { counterId: activeCounter.id });
      } else if (key === "h" && activeToken) {
        e.preventDefault();
        void runAction("hold", { counterId: activeCounter.id });
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeCounter, activeToken, busyAction, runAction]);

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
        <div>
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-indigo-600 dark:text-slate-400 dark:hover:text-indigo-400"
          >
            <ArrowLeft className="size-3.5" /> Back to Dashboard
          </Link>
          <div className="mt-1 flex flex-wrap items-center gap-2.5">
            <span className="grid size-8 place-items-center rounded-lg bg-indigo-600 font-mono text-xs font-bold text-white">
              {snap.queue.prefix}
            </span>
            <h1 className="text-2xl font-extrabold tracking-tight">{snap.queue.name}</h1>
            <span className="text-sm text-slate-500 dark:text-slate-400">· {snap.queue.workspaceName}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => setScannerOpen(true)} className="btn btn-primary btn-sm">
            <ScanLine className="size-4" /> Scan Visitor QR
          </button>
          <button
            type="button"
            onClick={() => setWalkInOpen(true)}
            className="btn btn-secondary btn-sm"
          >
            <UserPlus className="size-4" /> Walk-In Token
          </button>
          <Link href={`/dashboard/queues/${snap.queue.id}/history`} className="btn btn-secondary btn-sm">
            <History className="size-4" /> History
          </Link>
          <Link href={`/dashboard/queues/${snap.queue.id}/qr`} className="btn btn-secondary btn-sm">
            <QrCode className="size-4" /> QR Poster
          </Link>
          <Link
            href={`/tv/${snap.queue.workspaceSlug}/${snap.queue.slug}`}
            target="_blank"
            className="btn btn-secondary btn-sm"
          >
            <Monitor className="size-4" /> TV
          </Link>
        </div>
      </div>

      {/* Live Mini Stats + Counter Selector */}
      <div className="card flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-center">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold tracking-wider text-slate-500 uppercase dark:text-slate-400">
            Active Desk:
          </span>
          {snap.counters.length === 0 ? (
            <span className="text-sm text-rose-600">No counters configured — add one in the dashboard.</span>
          ) : (
            snap.counters.map((c) => {
              const st = COUNTER_STYLES[c.status as CounterStatusName] ?? COUNTER_STYLES.OPEN;
              const selected = c.id === activeCounter?.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedCounterId(c.id)}
                  className={cn(
                    "inline-flex items-center gap-2 rounded-xl px-3 py-1.5 text-sm font-semibold transition",
                    selected
                      ? "bg-indigo-600 text-white shadow-sm shadow-indigo-600/25"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700",
                  )}
                >
                  <span className={cn("size-2 rounded-full", selected ? "bg-white" : st.dot)} />
                  {c.name}
                  {c.activeToken && (
                    <span
                      className={cn(
                        "rounded px-1.5 py-0.5 font-mono text-[11px]",
                        selected ? "bg-white/20 text-white" : "bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300",
                      )}
                    >
                      {c.activeToken.code}
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 dark:text-slate-400">
          <span>
            Waiting: <strong className="text-slate-900 dark:text-white">{snap.stats.waiting}</strong>
          </span>
          <span>
            Served: <strong className="text-emerald-600 dark:text-emerald-400">{snap.stats.served}</strong>
          </span>
          <span>
            Avg Wait: <strong className="text-slate-900 dark:text-white">{formatMinutes(snap.stats.avgWaitSeconds)}</strong>
          </span>
        </div>
      </div>

      {/* Main Grid: Active Counter Console + Waiting / Parked Lists */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Active Token Console */}
        <div className="space-y-6 lg:col-span-7">
          <section className="card p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 pb-4 dark:border-slate-800">
              <div>
                <p className="text-xs font-bold tracking-wider text-slate-500 uppercase dark:text-slate-400">
                  {activeCounter ? activeCounter.name : "No Counter"}
                </p>
                <p className="text-xs text-slate-400">Shortcuts: N Next · R Recall · S Served · H Hold</p>
              </div>
              {activeCounter && (
                <div className="flex items-center rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
                  {COUNTER_STATES.map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setCounterStatus(st)}
                      className={cn(
                        "rounded-lg px-2.5 py-1 text-xs font-semibold transition",
                        activeCounter.status === st
                          ? st === "OPEN"
                            ? "bg-emerald-600 text-white"
                            : st === "BREAK"
                              ? "bg-amber-500 text-white"
                              : "bg-slate-600 text-white"
                          : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white",
                      )}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Current Token Display */}
            <div className="my-6 flex flex-col items-center justify-center rounded-2xl bg-slate-50 px-6 py-8 text-center dark:bg-slate-950/60">
              {activeToken ? (
                <>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={activeToken.status} />
                    {activeToken.isPriority && <PriorityBadge />}
                    {activeToken.recallCount > 0 && (
                      <span className="pill bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/30">
                        Recalled ×{activeToken.recallCount}
                      </span>
                    )}
                  </div>
                  <p className="mt-3 font-mono text-6xl font-black tracking-tight text-slate-900 sm:text-7xl dark:text-white">
                    {activeToken.code}
                  </p>
                  <p className="mt-2 text-base font-semibold text-slate-700 dark:text-slate-200">
                    {activeToken.customerName || "Walk-in Visitor"}
                    {activeToken.customerPhone && (
                      <span className="ml-2 font-mono text-sm font-normal text-slate-500">
                        {activeToken.customerPhone}
                      </span>
                    )}
                  </p>
                  <p suppressHydrationWarning className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Issued {formatClock(activeToken.issuedAt)} · Called{" "}
                    {timeSince(activeToken.calledAt ?? activeToken.issuedAt, now)} ago
                  </p>
                </>
              ) : (
                <div className="py-4">
                  <p className="text-lg font-bold text-slate-700 dark:text-slate-300">Counter is ready</p>
                  <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                    {snap.waiting.length > 0
                      ? `${snap.waiting.length} visitor${snap.waiting.length === 1 ? "" : "s"} waiting — press Call Next (N) to bring them up.`
                      : "No visitors are waiting in this queue right now."}
                  </p>
                </div>
              )}
            </div>

            {/* One-Tap Action Buttons */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <button
                type="button"
                disabled={!activeCounter || activeCounter.status !== "OPEN" || Boolean(busyAction)}
                onClick={() => activeCounter && void runAction("next", { counterId: activeCounter.id })}
                className="btn btn-primary btn-lg col-span-2 sm:col-span-3"
              >
                {busyAction === "next" ? <Loader2 className="size-5 animate-spin" /> : <Play className="size-5" />}
                Call Next Token <kbd className="kbd ml-1">N</kbd>
              </button>

              <button
                type="button"
                disabled={!activeToken || Boolean(busyAction)}
                onClick={() => activeCounter && void runAction("recall", { counterId: activeCounter.id })}
                className="btn btn-warning"
              >
                <BellRing className="size-4" /> Recall <kbd className="kbd">R</kbd>
              </button>

              <button
                type="button"
                disabled={!activeToken || Boolean(busyAction)}
                onClick={() => activeCounter && void runAction("serve", { counterId: activeCounter.id })}
                className="btn btn-success"
              >
                <CheckCircle2 className="size-4" /> Mark Served <kbd className="kbd">S</kbd>
              </button>

              {activeToken?.status === "CALLED" ? (
                <button
                  type="button"
                  disabled={Boolean(busyAction)}
                  onClick={() => activeCounter && void runAction("start", { counterId: activeCounter.id })}
                  className="btn btn-secondary"
                >
                  <UserCheck className="size-4" /> Start Serving
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!activeToken || Boolean(busyAction)}
                  onClick={() => activeCounter && void runAction("hold", { counterId: activeCounter.id })}
                  className="btn btn-secondary"
                >
                  <PauseCircle className="size-4" /> Hold <kbd className="kbd">H</kbd>
                </button>
              )}

              {activeToken?.status === "CALLED" && (
                <button
                  type="button"
                  disabled={Boolean(busyAction)}
                  onClick={() => activeCounter && void runAction("hold", { counterId: activeCounter.id })}
                  className="btn btn-secondary"
                >
                  <PauseCircle className="size-4" /> Hold <kbd className="kbd">H</kbd>
                </button>
              )}

              <button
                type="button"
                disabled={!activeToken || Boolean(busyAction)}
                onClick={() => activeCounter && void runAction("skip", { counterId: activeCounter.id })}
                className="btn btn-secondary"
              >
                <SkipForward className="size-4" /> Skip
              </button>
            </div>
          </section>

          {/* Recently Served / Activity */}
          {snap.recent.length > 0 && (
            <section className="card p-5">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold tracking-wider text-slate-500 uppercase dark:text-slate-400">
                  Recent Activity · Undo / Recover
                </h2>
                <span className="text-xs text-slate-400">Click ••• to recover served tokens</span>
              </div>
              <div className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
                {snap.recent.map((t) => (
                  <div key={t.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="font-mono font-bold">{t.code}</span>
                      <span className="truncate text-slate-600 dark:text-slate-300">
                        {t.customerName || "Anonymous"}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="text-xs text-slate-400">{formatClock(t.completedAt)}</span>
                      <StatusBadge status={t.status} />
                      {t.status === "SERVED" && (
                        <RecoveryMenu
                          token={t}
                          canRecall={Boolean(activeCounter && activeCounter.status === "OPEN")}
                          counterName={activeCounter?.name ?? "Counter"}
                          onRecall={() =>
                            activeCounter && void runAction("resume", { counterId: activeCounter.id, tokenId: t.id })
                          }
                          onHold={() => void runAction("holdToken", { tokenId: t.id })}
                          onWaiting={() => void runAction("requeue", { tokenId: t.id })}
                        />
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>

        {/* Right: Waiting Queue & Parked (Hold / Skipped) */}
        <div className="space-y-6 lg:col-span-5">
          {/* Waiting Line */}
          <section className="card p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold">Waiting Line ({snap.waiting.length})</h2>
              <span className="text-xs text-slate-400">Priority served first</span>
            </div>

            {snap.waiting.length === 0 ? (
              <p className="mt-6 pb-4 text-center text-sm text-slate-500 dark:text-slate-400">
                Queue is empty. Share the QR poster or issue a walk-in token.
              </p>
            ) : (
              <div className="mt-3 max-h-[380px] divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
                {snap.waiting.map((t, idx) => (
                  <TokenRow
                    key={t.id}
                    token={t}
                    position={idx + 1}
                    now={now}
                    onCall={
                      activeCounter && activeCounter.status === "OPEN"
                        ? () => void runAction("resume", { counterId: activeCounter.id, tokenId: t.id })
                        : undefined
                    }
                    onCancel={() => void runAction("cancel", { tokenId: t.id })}
                  />
                ))}
              </div>
            )}
          </section>

          {/* Hold / Skipped Sidebar */}
          <section className="card p-5">
            <h2 className="text-base font-bold">On Hold / Skipped ({snap.parked.length})</h2>
            {snap.parked.length === 0 ? (
              <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">
                Held or skipped visitors appear here so you can call them back anytime.
              </p>
            ) : (
              <div className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
                {snap.parked.map((t) => (
                  <div key={t.id} className="flex items-center justify-between gap-2 py-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm font-bold">{t.code}</span>
                        <StatusBadge status={t.status} />
                        {t.isPriority && <PriorityBadge />}
                      </div>
                      <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                        {t.customerName || "Walk-in"} · issued {formatClock(t.issuedAt)}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        disabled={!activeCounter || activeCounter.status !== "OPEN"}
                        onClick={() =>
                          activeCounter && void runAction("resume", { counterId: activeCounter.id, tokenId: t.id })
                        }
                        className="btn btn-primary btn-sm"
                        title="Back to Counter (Recall)"
                      >
                        Recall
                      </button>
                      <RecoveryMenu
                        token={t}
                        canRecall={Boolean(activeCounter && activeCounter.status === "OPEN")}
                        counterName={activeCounter?.name ?? "Counter"}
                        onRecall={() =>
                          activeCounter && void runAction("resume", { counterId: activeCounter.id, tokenId: t.id })
                        }
                        onHold={t.status !== "HOLD" ? () => void runAction("holdToken", { tokenId: t.id }) : undefined}
                        onWaiting={() => void runAction("requeue", { tokenId: t.id })}
                        onCancel={() => void runAction("cancel", { tokenId: t.id })}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Staff QR Scanner Modal */}
      <ScannerModal
        open={scannerOpen}
        onClose={closeScanner}
        queueId={snap.queue.id}
        counterId={activeCounter?.id ?? null}
        counterName={activeCounter?.name ?? null}
        onCheckedIn={poll.refresh}
      />

      {/* Walk-In Manual Issue Modal (isolated state so polling/ticks never interrupt typing) */}
      <WalkInModal
        open={walkInOpen}
        onClose={closeWalkIn}
        queueId={snap.queue.id}
        onIssued={poll.refresh}
      />
    </div>
  );
}

const WalkInModal = memo(function WalkInModal({
  open,
  onClose,
  queueId,
  onIssued,
}: {
  open: boolean;
  onClose: () => void;
  queueId: string;
  onIssued: () => Promise<void> | void;
}) {
  const toast = useToast();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [priority, setPriority] = useState(false);
  const [busy, setBusy] = useState(false);
  const [issued, setIssued] = useState<{ id: string; code: string; qrSecret: string } | null>(null);

  useEffect(() => {
    if (!open) {
      setName("");
      setPhone("");
      setPriority(false);
      setIssued(null);
    }
  }, [open]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await api<{ token: { id: string; code: string; qrSecret: string } }>(
        `/api/admin/queues/${queueId}/walk-in`,
        {
          body: {
            customerName: name.trim() || null,
            customerPhone: phone.trim() || null,
            isPriority: priority,
          },
        },
      );
      setIssued(res.token);
      toast.success(`Issued walk-in token ${res.token.code}`);
      await onIssued();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Issue Walk-In Token"
      description="Quickly add a visitor without a smartphone to the queue."
      size="sm"
    >
      {!issued ? (
        <form onSubmit={submit} className="space-y-4">
          <div>
            <label htmlFor="walkin-name" className="label">
              Visitor name (optional)
            </label>
            <input
              id="walkin-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ramesh Kumar"
              className="input"
            />
          </div>
          <div>
            <label htmlFor="walkin-phone" className="label">
              Phone number (optional)
            </label>
            <input
              id="walkin-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98765 43210"
              className="input"
            />
          </div>
          <label className="flex cursor-pointer items-center gap-2.5 text-sm">
            <input
              type="checkbox"
              checked={priority}
              onChange={(e) => setPriority(e.target.checked)}
              className="size-4 rounded accent-indigo-600"
            />
            <span>Senior / Priority visitor</span>
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} className="btn btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={busy} className="btn btn-primary">
              {busy ? "Issuing…" : "Issue Token"}
            </button>
          </div>
        </form>
      ) : (
        <div className="space-y-4 text-center">
          <p className="text-xs font-bold tracking-wider text-emerald-600 uppercase dark:text-emerald-400">
            Token Issued
          </p>
          <p className="font-mono text-5xl font-black">{issued.code}</p>
          <div className="mx-auto inline-block rounded-2xl bg-white p-4 ring-1 ring-slate-200">
            <QRCodeSVG value={issued.qrSecret} size={160} level="M" />
          </div>
          <div className="flex justify-center gap-2 pt-2">
            <Link href={`/t/${issued.id}`} target="_blank" className="btn btn-secondary btn-sm">
              <ExternalLink className="size-3.5" /> Open Pass
            </Link>
            <button type="button" onClick={onClose} className="btn btn-primary btn-sm">
              Done
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
});

function RecoveryMenu({
  token,
  canRecall,
  counterName,
  onRecall,
  onHold,
  onWaiting,
  onCancel,
}: {
  token: DeskToken;
  canRecall: boolean;
  counterName: string;
  onRecall: () => void;
  onHold?: () => void;
  onWaiting: () => void;
  onCancel?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="btn btn-ghost btn-sm p-1.5"
        aria-label={`Recovery actions for ${token.code}`}
        title="Recover / undo token"
      >
        <MoreHorizontal className="size-4" />
      </button>
      {open && (
        <div className="card absolute right-0 z-30 mt-1 w-56 p-1.5 text-left shadow-xl">
          <button
            type="button"
            disabled={!canRecall}
            onClick={() => {
              setOpen(false);
              onRecall();
            }}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-indigo-50 hover:text-indigo-700 disabled:opacity-40 dark:text-slate-200 dark:hover:bg-indigo-500/15 dark:hover:text-indigo-300"
          >
            <BellRing className="size-3.5 shrink-0" />
            <span className="truncate">Back to {counterName} (Recall)</span>
          </button>
          {onHold && (
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onHold();
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <PauseCircle className="size-3.5 shrink-0" />
              <span>Move to Hold</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onWaiting();
            }}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <RotateCcw className="size-3.5 shrink-0" />
            <span>Return to Waiting</span>
          </button>
          {onCancel && (
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onCancel();
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10"
            >
              <XCircle className="size-3.5 shrink-0" />
              <span>Cancel Token</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function TokenRow({
  token,
  position,
  now,
  onCall,
  onCancel,
}: {
  token: DeskToken;
  position: number;
  now: number;
  onCall?: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-2 py-3">
      <div className="flex min-w-0 items-center gap-3">
        <span className="grid size-6 shrink-0 place-items-center rounded-full bg-slate-100 text-[11px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
          {position}
        </span>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="font-mono text-sm font-bold">{token.code}</span>
            {token.isPriority && <PriorityBadge />}
          </div>
          <p className="truncate text-xs text-slate-500 dark:text-slate-400">
            {token.customerName || "Anonymous"} · waiting {timeSince(token.issuedAt, now)}
          </p>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        {onCall && (
          <button type="button" onClick={onCall} className="btn btn-secondary btn-sm">
            Call
          </button>
        )}
        <button
          type="button"
          onClick={onCancel}
          className="btn btn-ghost btn-sm p-1.5 text-rose-600"
          title="Cancel token"
        >
          <XCircle className="size-3.5" />
        </button>
      </div>
    </div>
  );
}
