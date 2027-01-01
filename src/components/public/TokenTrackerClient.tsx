"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import {
  AlertTriangle,
  ArrowDown,
  Bell,
  BellOff,
  BellRing,
  CheckCircle2,
  Clock,
  Coffee,
  Loader2,
  MapPin,
  PauseCircle,
  SkipForward,
  Users,
  XCircle,
  Zap,
} from "lucide-react";
import type { PublicTokenSnapshot } from "@/lib/snapshots";
import { cn, formatClock } from "@/lib/format";
import { api, errorMessage } from "@/lib/api-client";
import { isAudioUnlocked, playChime, playMilestoneChime, unlockAudio, vibrate } from "@/lib/sound";
import { usePolling } from "@/hooks/usePolling";
import { Logo } from "@/components/Logo";
import { ThemeToggle } from "@/components/ThemeToggle";
import { PriorityBadge, StatusBadge } from "@/components/ui/StatusBadge";
import { useToast } from "@/components/ui/Toaster";

export function TokenTrackerClient({ initialSnapshot }: { initialSnapshot: PublicTokenSnapshot }) {
  const toast = useToast();
  const poll = usePolling<PublicTokenSnapshot>(
    `/api/public/tokens/${initialSnapshot.token.id}`,
    3000,
    initialSnapshot,
  );
  const snap = poll.data ?? initialSnapshot;
  const { token, queue } = snap;

  const [soundOn, setSoundOn] = useState(false);
  const [flashBanner, setFlashBanner] = useState<
    "ahead-10" | "ahead-5" | "ahead-3" | "ahead-2" | "ahead-1" | "called" | null
  >(null);
  const [busyAction, setBusyAction] = useState<"step-back" | "cancel" | null>(null);

  const triggeredMilestonesRef = useRef<Set<string>>(new Set());
  const prevAheadRef = useRef<number | null>(snap.ahead);
  const prevStatusRef = useRef<string>(token.status);
  const lastCallSigRef = useRef<string>(
    token.status === "CALLED" ? `${token.calledAt ?? ""}:${token.announcedAt ?? ""}:${token.recallCount}` : "",
  );

  useEffect(() => {
    setSoundOn(isAudioUnlocked());
  }, []);

  const toggleSound = async () => {
    if (soundOn) {
      setSoundOn(false);
      return;
    }
    const ok = await unlockAudio();
    setSoundOn(ok);
    if (ok) {
      playChime(false);
      toast.info("Sound alerts enabled");
    } else {
      toast.error("Browser blocked audio — tap again to enable");
    }
  };

  // Progressive alert milestones: 10 → 5 → 3 → 2 → 1 → Called / Recalled
  useEffect(() => {
    const triggered = triggeredMilestonesRef.current;
    const prevAhead = prevAheadRef.current;
    const prevStatus = prevStatusRef.current;
    prevAheadRef.current = snap.ahead;
    prevStatusRef.current = token.status;

    if (token.status === "CALLED") {
      const sig = `${token.calledAt ?? ""}:${token.announcedAt ?? ""}:${token.recallCount}`;
      if (!triggered.has("called") || sig !== lastCallSigRef.current) {
        triggered.add("called");
        lastCallSigRef.current = sig;
        setFlashBanner("called");
        if (soundOn) playMilestoneChime("called");
        vibrate([500, 150, 500, 150, 600]);
      }
      return;
    }

    if (token.status === "WAITING" && snap.ahead !== null) {
      // If returned to WAITING by staff or moved back in line, reset milestones now ahead of them
      if (prevStatus !== "WAITING" || (prevAhead !== null && snap.ahead > prevAhead)) {
        for (const m of [10, 5, 3, 2, 1]) {
          if (snap.ahead >= m) triggered.delete(`ahead-${m}`);
        }
        triggered.delete("called");
      }

      // Determine which milestone to fire (including safeguard when jumping straight to <= 1)
      let key: "ahead-10" | "ahead-5" | "ahead-3" | "ahead-2" | "ahead-1" | null = null;
      if (snap.ahead <= 1) {
        key = "ahead-1";
      } else if (snap.ahead === 2) {
        key = "ahead-2";
      } else if (snap.ahead === 3) {
        key = "ahead-3";
      } else if (snap.ahead === 5) {
        key = "ahead-5";
      } else if (snap.ahead === 10) {
        key = "ahead-10";
      }

      if (key && !triggered.has(key)) {
        triggered.add(key);
        setFlashBanner(key);
        if (soundOn) playMilestoneChime(key);
        const patterns: Record<typeof key, number[]> = {
          "ahead-10": [200, 100, 200],
          "ahead-5": [250, 100, 250],
          "ahead-3": [300, 100, 300],
          "ahead-2": [350, 100, 350, 100, 200],
          "ahead-1": [400, 120, 400, 120, 400],
        };
        vibrate(patterns[key]);
      }
    } else if (token.status !== "WAITING") {
      setFlashBanner(null);
    }
  }, [token.status, token.calledAt, token.announcedAt, token.recallCount, snap.ahead, soundOn]);

  const stepBack = async () => {
    setBusyAction("step-back");
    try {
      const res = await api<{ message: string; moved?: number }>(`/api/public/tokens/${token.id}/step-back`, {
        method: "POST",
      });
      // Reset any milestone that is now ahead of the visitor again so it can re-alert
      const newAhead = (snap.ahead ?? 0) + (res.moved ?? 2);
      for (const m of [10, 5, 3, 2, 1]) {
        if (newAhead >= m) triggeredMilestonesRef.current.delete(`ahead-${m}`);
      }
      triggeredMilestonesRef.current.delete("called");
      toast.success(res.message);
      await poll.refresh();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusyAction(null);
    }
  };

  const cancelToken = async () => {
    if (!window.confirm("Leave this queue and cancel your token?")) return;
    setBusyAction("cancel");
    try {
      const res = await api<{ message: string }>(`/api/public/tokens/${token.id}/cancel`, { method: "POST" });
      toast.info(res.message);
      await poll.refresh();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusyAction(null);
    }
  };

  const isCalled = token.status === "CALLED";
  const isServing = token.status === "SERVING";
  const isWaiting = token.status === "WAITING";
  const isHold = token.status === "HOLD";
  const isSkipped = token.status === "SKIPPED";
  const isDone = token.status === "SERVED" || token.status === "CANCELED";

  const allCountersClosed =
    snap.counters.length > 0 && snap.openCounters === 0 && snap.breakCounters === 0;
  const allCountersOnBreak =
    snap.counters.length > 0 && snap.openCounters === 0 && snap.breakCounters > 0;
  const counterClosedBanner =
    !isDone && (token.counterStatus === "CLOSED" || allCountersClosed);
  const counterBreakBanner =
    !isDone && !counterClosedBanner && (token.counterStatus === "BREAK" || allCountersOnBreak);

  return (
    <div className="flex min-h-dvh flex-col bg-slate-50 dark:bg-slate-950">
      <header className="flex h-14 items-center justify-between px-4 sm:px-6">
        <Logo />
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={toggleSound}
            className={cn(
              "btn btn-sm",
              soundOn
                ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30"
                : "btn-secondary",
            )}
          >
            {soundOn ? <Bell className="size-3.5" /> : <BellOff className="size-3.5" />}
            {soundOn ? "Chime On" : "Enable Chime"}
          </button>
          <ThemeToggle />
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 px-4 py-4">
        {/* Flash Alert Banner */}
        {isHold && (
          <div className="flex items-center justify-center gap-2.5 rounded-2xl bg-orange-500 px-5 py-4 text-center text-white shadow-lg shadow-orange-500/25">
            <PauseCircle className="size-5 shrink-0" />
            <div className="text-left">
              <p className="text-xs font-bold tracking-widest uppercase">Token On Hold</p>
              <p className="text-sm font-bold">Your token is on hold — check with the desk</p>
            </div>
          </div>
        )}
        {isSkipped && (
          <div className="flex items-center justify-center gap-2.5 rounded-2xl bg-rose-600 px-5 py-4 text-center text-white shadow-lg shadow-rose-600/25">
            <SkipForward className="size-5 shrink-0" />
            <div className="text-left">
              <p className="text-xs font-bold tracking-widest uppercase">Token Skipped</p>
              <p className="text-sm font-bold">Your token was skipped — please contact staff to resume</p>
            </div>
          </div>
        )}
        {counterClosedBanner && (
          <div className="flex items-center justify-center gap-2.5 rounded-2xl bg-rose-600 px-5 py-3.5 text-white shadow-md">
            <AlertTriangle className="size-5 shrink-0" />
            <p className="text-sm font-bold">
              {token.counterStatus === "CLOSED" && token.counterName
                ? `${token.counterName} is closed`
                : "Counter is closed"}
            </p>
          </div>
        )}
        {counterBreakBanner && (
          <div className="flex items-center justify-center gap-2.5 rounded-2xl bg-amber-500 px-5 py-3.5 text-white shadow-md">
            <Coffee className="size-5 shrink-0" />
            <p className="text-sm font-bold">
              {token.counterStatus === "BREAK" && token.counterName
                ? `${token.counterName} is currently on break — please wait a moment`
                : "Counter is currently on break — please wait a moment"}
            </p>
          </div>
        )}
        {/* High-Contrast Glanceable Urgency Takeover Banners */}
        {(isCalled || isServing || flashBanner === "called") && (
          <div className="animate-flash rounded-3xl bg-gradient-to-br from-emerald-500 via-emerald-600 to-teal-600 px-6 py-7 text-center text-white shadow-2xl shadow-emerald-600/40 ring-4 ring-emerald-400/50">
            <div className="mx-auto grid size-14 place-items-center rounded-2xl bg-white/20 backdrop-blur-sm">
              <BellRing className="size-8 animate-bounce" />
            </div>
            <p className="mt-3 text-3xl font-black tracking-tight uppercase sm:text-4xl">
              {isServing ? "NOW SERVING" : "IT'S YOUR TURN!"}
            </p>
            <div className="mt-4 inline-flex items-center gap-2 rounded-2xl bg-white px-5 py-3 text-xl font-black tracking-tight text-emerald-800 shadow-lg uppercase sm:text-2xl">
              <MapPin className="size-6 shrink-0 text-emerald-600" />
              <span>GO TO {token.counterName ?? "THE COUNTER"}</span>
            </div>
          </div>
        )}

        {isWaiting && snap.ahead !== null && snap.ahead <= 1 && (
          <div
            key={flashBanner ?? `ahead-${snap.ahead}`}
            className="animate-flash rounded-3xl bg-gradient-to-br from-rose-600 via-red-600 to-orange-600 px-6 py-6 text-center text-white shadow-2xl shadow-rose-600/35 ring-4 ring-rose-400/50"
          >
            <div className="mx-auto inline-flex items-center gap-2 rounded-full bg-white/20 px-4 py-1 text-xs font-black tracking-widest uppercase">
              <Zap className="size-4 fill-current" /> HIGH PRIORITY · NEXT UP
            </div>
            <p className="mt-2.5 text-4xl font-black tracking-tight uppercase">YOU&apos;RE NEXT!</p>
            <p className="mt-1.5 text-base font-bold text-rose-100">
              {snap.ahead === 0
                ? "Stay right at the counter — calling you next"
                : "1 person ahead — head to the desk now"}
            </p>
          </div>
        )}

        {isWaiting && snap.ahead === 2 && (
          <div
            key={flashBanner ?? "ahead-2"}
            className="animate-flash rounded-3xl bg-gradient-to-r from-orange-600 to-rose-600 px-5 py-5 text-center text-white shadow-xl shadow-orange-600/30 ring-2 ring-orange-400/60"
          >
            <div className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3.5 py-1 text-xs font-black tracking-widest uppercase">
              <AlertTriangle className="size-4" /> 2 AWAY · ALMOST UP
            </div>
            <p className="mt-2 text-2xl font-black tracking-tight">Please head toward the counter</p>
          </div>
        )}

        {isWaiting && snap.ahead === 3 && (
          <div
            key={flashBanner ?? "ahead-3"}
            className="animate-flash rounded-3xl bg-gradient-to-r from-amber-500 to-orange-500 px-5 py-4 text-center text-white shadow-lg shadow-amber-500/25 ring-2 ring-amber-300/60"
          >
            <div className="inline-flex items-center gap-1.5 rounded-full bg-black/15 px-3.5 py-1 text-xs font-black tracking-widest uppercase">
              <Zap className="size-4 fill-current" /> 3 AWAY · HEAD BACK
            </div>
            <p className="mt-1.5 text-xl font-extrabold">3 people ahead — almost your turn!</p>
          </div>
        )}

        {isWaiting && (snap.ahead === 5 || snap.ahead === 10) && (
          <div
            key={flashBanner ?? `ahead-${snap.ahead}`}
            className="flex items-center justify-between gap-3 rounded-2xl bg-amber-50 px-4 py-3 text-amber-900 ring-1 ring-amber-300 dark:bg-amber-500/15 dark:text-amber-200 dark:ring-amber-500/40"
          >
            <div className="flex items-center gap-2.5">
              <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-amber-500 text-white">
                <Bell className="size-4" />
              </span>
              <div>
                <p className="text-xs font-black tracking-wider uppercase">Get Ready</p>
                <p className="text-sm font-bold">
                  {snap.ahead === 5 ? "5 spots remaining — start heading back" : "10 spots remaining — you're in the queue"}
                </p>
              </div>
            </div>
            <span className="rounded-xl bg-amber-500 px-2.5 py-1 font-mono text-sm font-black text-white">
              {snap.ahead}
            </span>
          </div>
        )}

        {/* Main Ticket Card */}
        <div
          className={cn(
            "card overflow-hidden transition-shadow",
            (isCalled || isServing) && "ring-4 ring-emerald-500/70 shadow-2xl shadow-emerald-500/20",
            isWaiting && snap.ahead !== null && snap.ahead <= 1 && "ring-4 ring-rose-500/70 shadow-xl shadow-rose-500/20",
            isWaiting && snap.ahead === 2 && "ring-2 ring-orange-500/80 shadow-lg shadow-orange-500/20",
            isWaiting && snap.ahead === 3 && "ring-2 ring-amber-400/80 shadow-lg shadow-amber-500/15",
          )}
        >
          <div className="border-b border-slate-200/80 px-6 py-4 text-center dark:border-slate-800">
            <p className="text-xs font-bold tracking-wider text-indigo-600 uppercase dark:text-indigo-400">
              {queue.workspaceName}
            </p>
            <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">{queue.name}</p>
          </div>

          <div className="px-6 py-7 text-center">
            <div className="flex items-center justify-center gap-2">
              <StatusBadge status={token.status} />
              {token.isPriority && <PriorityBadge />}
            </div>

            <p className="mt-4 font-mono text-6xl font-black tracking-tight text-slate-900 sm:text-7xl dark:text-white">
              {token.code}
            </p>

            {token.customerName && (
              <p className="mt-1.5 text-sm font-semibold text-slate-600 dark:text-slate-300">{token.customerName}</p>
            )}
            <p className="mt-1 text-xs text-slate-400">Issued at {formatClock(token.issuedAt)}</p>

            {/* Assigned Counter Callout */}
            {(isCalled || isServing) && token.counterName && (
              <div className="mt-5 inline-flex items-center gap-2 rounded-2xl bg-emerald-50 px-5 py-3 text-sm font-bold text-emerald-800 ring-1 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30">
                <MapPin className="size-4" />
                {isServing ? `Being served at ${token.counterName}` : `Go to ${token.counterName}`}
              </div>
            )}

            {/* Done State */}
            {token.status === "SERVED" && (
              <div className="mt-5 rounded-2xl bg-emerald-50 p-4 text-sm text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300">
                <CheckCircle2 className="mx-auto size-7 text-emerald-500" />
                <p className="mt-2 font-bold">Thank you for visiting!</p>
                <p className="text-xs opacity-80">Your token was completed at {formatClock(token.completedAt)}.</p>
              </div>
            )}
            {token.status === "CANCELED" && (
              <div className="mt-5 rounded-2xl bg-rose-50 p-4 text-sm text-rose-800 dark:bg-rose-500/10 dark:text-rose-300">
                <XCircle className="mx-auto size-7 text-rose-500" />
                <p className="mt-2 font-bold">Token Canceled</p>
                <Link
                  href={`/q/${queue.workspaceSlug}/${queue.slug}`}
                  className="btn btn-primary btn-sm mt-3"
                >
                  Rejoin Queue
                </Link>
              </div>
            )}

            {/* Live Wait Metrics */}
            {isWaiting && (
              <div className="mt-6 grid grid-cols-2 gap-3">
                <div className="rounded-2xl bg-slate-50 p-4 dark:bg-slate-800/60">
                  <div className="flex items-center justify-center gap-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
                    <Users className="size-3.5 text-sky-500" /> People Ahead
                  </div>
                  <p className="mt-1 text-3xl font-black">{snap.ahead ?? 0}</p>
                </div>
                <div className="rounded-2xl bg-slate-50 p-4 dark:bg-slate-800/60">
                  <div className="flex items-center justify-center gap-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
                    <Clock className="size-3.5 text-amber-500" /> Est. Wait
                  </div>
                  <p className="mt-1 text-3xl font-black">
                    {snap.estWaitMins ? `~${snap.estWaitMins}m` : "Soon"}
                  </p>
                </div>
              </div>
            )}

            {/* Now Serving Strip */}
            {snap.nowServing.length > 0 && !isDone && (
              <div className="mt-4 rounded-xl bg-slate-50 px-4 py-3 text-left text-xs dark:bg-slate-800/50">
                <p className="font-bold tracking-wider text-slate-400 uppercase">Now Serving</p>
                <div className="mt-1.5 flex flex-wrap gap-2">
                  {snap.nowServing.map((c) => (
                    <span
                      key={c.counterName}
                      className="rounded-lg bg-white px-2.5 py-1 font-semibold text-slate-700 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-200 dark:ring-slate-700"
                    >
                      <span className="font-mono font-black text-indigo-600 dark:text-indigo-400">{c.code}</span> ·{" "}
                      {c.counterName}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Per-Token Anti-Spoof QR Code */}
            {!isDone && (
              <div className="mt-6 border-t border-dashed border-slate-200 pt-6 dark:border-slate-800">
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Show this QR pass to staff at the desk
                </p>
                <div className="mx-auto mt-3 inline-block rounded-2xl bg-white p-3.5 shadow-sm ring-1 ring-slate-200">
                  <QRCodeSVG value={token.qrSecret} size={168} level="M" />
                </div>
              </div>
            )}
          </div>

          {/* Self-Service Controls */}
          {!isDone && !isServing && (
            <div className="flex flex-col gap-2 border-t border-slate-200/80 bg-slate-50/70 p-4 sm:flex-row dark:border-slate-800 dark:bg-slate-900/70">
              {isWaiting && (
                <button
                  type="button"
                  disabled={Boolean(busyAction) || (snap.behind ?? 0) === 0}
                  onClick={stepBack}
                  className="btn btn-secondary flex-1"
                  title={(snap.behind ?? 0) === 0 ? "You are already at the back of the line" : undefined}
                >
                  {busyAction === "step-back" ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <ArrowDown className="size-4" />
                  )}
                  Step Back 2 Spots
                </button>
              )}
              <button
                type="button"
                disabled={Boolean(busyAction)}
                onClick={cancelToken}
                className="btn btn-danger-soft flex-1"
              >
                {busyAction === "cancel" ? <Loader2 className="size-4 animate-spin" /> : <XCircle className="size-4" />}
                Cancel / Leave Queue
              </button>
            </div>
          )}
        </div>

        <p className="text-center text-xs text-slate-400">
          Updates automatically every 3 seconds · Keep this tab open for live chime alerts
        </p>
      </main>
    </div>
  );
}
