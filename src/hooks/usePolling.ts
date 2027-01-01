"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Short-interval polling with zero-flicker updates: the previous data stays on
 * screen while a request is in flight, and state only changes when the payload
 * actually differs. Pauses while the tab is hidden and refetches on focus.
 */
export function usePolling<T>(url: string | null, intervalMs = 3000, initialData?: T) {
  const [data, setData] = useState<T | undefined>(initialData);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<number | null>(null);
  const lastRaw = useRef<string>(initialData ? JSON.stringify(initialData) : "");
  const seq = useRef(0);

  const refresh = useCallback(async () => {
    if (!url) return;
    const mySeq = ++seq.current;
    try {
      const res = await fetch(url, { cache: "no-store", headers: { Accept: "application/json" } });
      const text = await res.text();
      if (mySeq !== seq.current) return; // a newer request superseded this one
      setStatus(res.status);
      if (!res.ok) {
        let message = `Request failed (${res.status})`;
        try {
          message = (JSON.parse(text) as { error?: string }).error ?? message;
        } catch {
          /* non-JSON error body */
        }
        setError(message);
        return;
      }
      setError(null);
      if (text !== lastRaw.current) {
        lastRaw.current = text;
        setData(JSON.parse(text) as T);
      }
    } catch {
      if (mySeq === seq.current) setError("Connection lost — retrying…");
    }
  }, [url]);

  useEffect(() => {
    if (!url) return;
    void refresh();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, intervalMs);
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onVisible);
    };
  }, [url, intervalMs, refresh]);

  return { data, error, status, refresh };
}

/** Ticks every `ms` so relative times ("waiting 4m") stay fresh between polls. */
export function useNow(ms = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), ms);
    return () => window.clearInterval(t);
  }, [ms]);
  return now;
}
