"use client";

import { useEffect, useRef, useState } from "react";
import { Maximize2, Minimize2, Star, Volume2, VolumeX } from "lucide-react";
import type { PublicQueueSnapshot } from "@/lib/snapshots";
import { cn, formatClock, spokenTokenCode } from "@/lib/format";
import { playChime, speak, unlockAudio } from "@/lib/sound";
import { useNow, usePolling } from "@/hooks/usePolling";

export function TvDisplayClient({ initialSnapshot }: { initialSnapshot: PublicQueueSnapshot }) {
  const poll = usePolling<PublicQueueSnapshot>(
    `/api/public/queues/${initialSnapshot.workspace.slug}/${initialSnapshot.queue.slug}`,
    2500,
    initialSnapshot,
  );
  const snap = poll.data ?? initialSnapshot;
  const now = useNow(1000);

  const [muted, setMuted] = useState(false);
  const [audioReady, setAudioReady] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [pulseKey, setPulseKey] = useState(0);

  // Track last announced signature per active call so we speak on every new call or recall
  const seenRef = useRef<Map<string, string>>(
    new Map(
      initialSnapshot.activeCalls.map((c) => [
        c.counterName,
        `${c.code}|${c.announcedAt ?? ""}|${c.recallCount}`,
      ]),
    ),
  );

  const enableVoice = async () => {
    const ok = await unlockAudio();
    setAudioReady(ok);
    setMuted(false);
    if (ok) playChime(false);
  };

  const toggleMute = async () => {
    if (muted || !audioReady) {
      await enableVoice();
    } else {
      setMuted(true);
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    }
  };

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
        setIsFullscreen(true);
      } else {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      /* fullscreen not supported */
    }
  };

  useEffect(() => {
    for (const call of snap.activeCalls) {
      const sig = `${call.code}|${call.announcedAt ?? ""}|${call.recallCount}`;
      const prev = seenRef.current.get(call.counterName);
      if (prev !== sig) {
        seenRef.current.set(call.counterName, sig);
        setPulseKey((k) => k + 1);
        if (!muted) {
          playChime(true);
          window.setTimeout(() => {
            speak(`${spokenTokenCode(call.code)}, please proceed to ${call.counterName}`);
          }, 450);
        }
      }
    }
  }, [snap.activeCalls, muted]);

  const clockStr = new Date(now).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

  return (
    <div className="flex min-h-dvh flex-col bg-slate-950 text-white selection:bg-indigo-500">
      {/* Top Bar */}
      <header className="flex items-center justify-between border-b border-slate-800 bg-slate-900/80 px-6 py-4 sm:px-10">
        <div>
          <p className="text-xs font-bold tracking-[0.2em] text-indigo-400 uppercase">{snap.workspace.name}</p>
          <h1 className="text-2xl font-black tracking-tight sm:text-3xl">{snap.queue.name}</h1>
        </div>

        <div className="flex items-center gap-3 sm:gap-4">
          <button
            type="button"
            onClick={toggleMute}
            className={cn(
              "inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition",
              !muted && audioReady
                ? "bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40 hover:bg-emerald-500/30"
                : "bg-slate-800 text-slate-200 ring-1 ring-slate-700 hover:bg-slate-700",
            )}
          >
            {muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
            {muted ? "Voice Muted" : audioReady ? "Voice On" : "Enable Voice"}
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            className="rounded-xl bg-slate-800 p-2.5 text-slate-300 ring-1 ring-slate-700 hover:bg-slate-700"
            aria-label="Toggle fullscreen"
          >
            {isFullscreen ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
          </button>

          <span className="hidden font-mono text-2xl font-bold text-slate-300 sm:inline">{clockStr}</span>
        </div>
      </header>

      {/* Main Split Display */}
      <main className="grid flex-1 grid-cols-1 gap-6 p-6 lg:grid-cols-12 lg:p-10">
        {/* Left: Giant NOW SERVING */}
        <section className="flex flex-col justify-between rounded-3xl bg-gradient-to-br from-indigo-950 via-slate-900 to-slate-900 p-8 ring-1 ring-indigo-500/30 lg:col-span-7 lg:p-12">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full bg-emerald-500/15 px-4 py-1.5 text-sm font-bold tracking-widest text-emerald-300 uppercase ring-1 ring-emerald-500/30">
              <span className="size-2.5 animate-pulse rounded-full bg-emerald-400" /> Now Serving
            </span>
          </div>

          <div key={pulseKey} className="my-10 animate-pop text-center">
            {snap.nowServing ? (
              <>
                <p className="font-mono text-8xl font-black tracking-tight text-white sm:text-[9rem] lg:text-[10.5rem] leading-none">
                  {snap.nowServing.code}
                </p>
                <p className="mt-6 text-2xl font-bold text-indigo-300 sm:text-4xl">
                  {snap.nowServing.counterName}
                </p>
              </>
            ) : (
              <div className="py-12">
                <p className="text-4xl font-extrabold text-slate-400">Waiting for Next Token</p>
                <p className="mt-3 text-lg text-slate-500">Please watch this screen for your number</p>
              </div>
            )}
          </div>

          {/* Other active counters if >1 desk is serving simultaneously */}
          {snap.activeCalls.length > 1 ? (
            <div className="grid grid-cols-2 gap-3 border-t border-white/10 pt-6">
              {snap.activeCalls.slice(1).map((c) => (
                <div key={c.counterName} className="rounded-2xl bg-white/5 px-5 py-3.5 ring-1 ring-white/10">
                  <p className="text-xs font-semibold tracking-wider text-slate-400 uppercase">{c.counterName}</p>
                  <p className="mt-1 font-mono text-3xl font-black text-white">{c.code}</p>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex items-center justify-between border-t border-white/10 pt-5 text-sm text-slate-400">
              <span>
                Open Desks: <strong className="text-white">{snap.openCounters}</strong>
              </span>
              <span>
                Waiting: <strong className="text-white">{snap.waitingCount}</strong>
              </span>
              <span>
                Est. Wait: <strong className="text-white">{snap.estWaitMins ? `~${snap.estWaitMins} min` : "Now"}</strong>
              </span>
            </div>
          )}
        </section>

        {/* Right: Next Waiting + Last 4 Called */}
        <div className="flex flex-col gap-6 lg:col-span-5">
          {/* Next 6 Waiting */}
          <section className="flex-1 rounded-3xl bg-slate-900 p-6 ring-1 ring-slate-800 sm:p-8">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold tracking-[0.18em] text-sky-400 uppercase">Up Next</h2>
              <span className="text-xs font-semibold text-slate-400">{snap.waitingCount} waiting</span>
            </div>
            {snap.nextWaiting.length === 0 ? (
              <p className="mt-8 text-center text-base text-slate-500">No tokens waiting</p>
            ) : (
              <div className="mt-5 grid grid-cols-2 gap-3">
                {snap.nextWaiting.map((t, idx) => (
                  <div
                    key={t.code}
                    className={cn(
                      "flex items-center justify-between rounded-2xl px-4 py-3.5 ring-1",
                      idx === 0
                        ? "bg-sky-500/15 ring-sky-400/40"
                        : "bg-slate-800/70 ring-slate-700/70",
                    )}
                  >
                    <span className="font-mono text-2xl font-black">{t.code}</span>
                    {t.isPriority && <Star className="size-4 fill-fuchsia-400 text-fuchsia-400" />}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Last 4 Called */}
          <section className="rounded-3xl bg-slate-900 p-6 ring-1 ring-slate-800 sm:p-8">
            <h2 className="text-sm font-bold tracking-[0.18em] text-slate-400 uppercase">Recently Called</h2>
            {snap.recentCalled.length === 0 ? (
              <p className="mt-4 text-sm text-slate-500">No recent calls yet</p>
            ) : (
              <div className="mt-4 divide-y divide-slate-800">
                {snap.recentCalled.map((t) => (
                  <div key={`${t.code}-${t.calledAt}`} className="flex items-center justify-between py-2.5">
                    <span className="font-mono text-xl font-bold text-slate-200">{t.code}</span>
                    <span className="text-sm font-medium text-slate-400">{t.counterName ?? "—"}</span>
                    <span className="font-mono text-xs text-slate-500">{formatClock(t.calledAt)}</span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
