"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, CameraOff, CheckCircle2, Keyboard, Loader2, RefreshCw, Search, ShieldAlert } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { PriorityBadge, StatusBadge } from "@/components/ui/StatusBadge";
import { api, errorMessage } from "@/lib/api-client";
import { formatClock } from "@/lib/format";
import { useToast } from "@/components/ui/Toaster";

type VerifiedToken = {
  id: string;
  code: string;
  status: string;
  customerName: string | null;
  customerPhone: string | null;
  isPriority: boolean;
  issuedAt: string | null;
  calledAt: string | null;
  counterName: string | null;
  ahead: number | null;
};

const READER_ID = "waitroom-qr-reader";

export function ScannerModal({
  open,
  onClose,
  queueId,
  counterId,
  counterName,
  onCheckedIn,
}: {
  open: boolean;
  onClose: () => void;
  queueId: string;
  counterId: string | null;
  counterName: string | null;
  onCheckedIn: () => Promise<void> | void;
}) {
  const toast = useToast();
  const [cameraState, setCameraState] = useState<"idle" | "starting" | "running" | "error">("idle");
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualCode, setManualCode] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [verified, setVerified] = useState<VerifiedToken | null>(null);
  const [checkingIn, setCheckingIn] = useState(false);

  const scannerRef = useRef<{ stop: () => Promise<void>; clear: () => void } | null>(null);
  const lastScanRef = useRef<{ text: string; at: number }>({ text: "", at: 0 });

  const stopCamera = useCallback(async () => {
    const inst = scannerRef.current;
    scannerRef.current = null;
    if (!inst) return;
    try {
      await inst.stop();
    } catch {
      /* already stopped */
    }
    try {
      inst.clear();
    } catch {
      /* ignore */
    }
  }, []);

  const verify = useCallback(
    async (payload: { qrSecret?: string; code?: string }) => {
      setVerifying(true);
      setVerifyError(null);
      try {
        const res = await api<{ token: VerifiedToken }>("/api/tokens/verify-scan", {
          body: { ...payload, queueId, ...(counterId ? { counterId } : {}) },
        });
        setVerified(res.token);
        await stopCamera();
        setCameraState("idle");
      } catch (err) {
        setVerifyError(errorMessage(err));
      } finally {
        setVerifying(false);
      }
    },
    [queueId, counterId, stopCamera],
  );

  const startCamera = useCallback(async () => {
    if (typeof window === "undefined") return;
    await stopCamera();
    setCameraError(null);
    setCameraState("starting");
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error("Camera access is not available in this browser or requires HTTPS/localhost.");
      }
      const { Html5Qrcode } = await import("html5-qrcode");
      const el = document.getElementById(READER_ID);
      if (!el) return;
      const qr = new Html5Qrcode(READER_ID);
      scannerRef.current = qr;
      await qr.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        (decodedText) => {
          const now = Date.now();
          if (decodedText === lastScanRef.current.text && now - lastScanRef.current.at < 2500) return;
          lastScanRef.current = { text: decodedText, at: now };
          void verify({ qrSecret: decodedText });
        },
        () => {
          /* ignore per-frame miss */
        },
      );
      setCameraState("running");
    } catch (err) {
      await stopCamera();
      setCameraState("error");
      const msg = errorMessage(err);
      setCameraError(
        /permission|NotAllowedError|denied/i.test(msg)
          ? "Camera permission was denied. Allow camera access or enter the token code manually below."
          : /NotFoundError|Requested device not found/i.test(msg)
            ? "No webcam detected on this device. Use the manual token code lookup below."
            : msg,
      );
    }
  }, [stopCamera, verify]);

  useEffect(() => {
    if (!open) {
      void stopCamera();
      setCameraState("idle");
      setCameraError(null);
      setVerifyError(null);
      setVerified(null);
      setManualCode("");
      return;
    }
    const timer = window.setTimeout(() => {
      void startCamera();
    }, 120);
    return () => {
      window.clearTimeout(timer);
      void stopCamera();
    };
  }, [open, startCamera, stopCamera]);

  const submitManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualCode.trim()) return;
    await verify({ code: manualCode.trim() });
  };

  const checkInNow = async () => {
    if (!verified || !counterId) return;
    setCheckingIn(true);
    try {
      const res = await api<{ message: string }>(`/api/admin/queues/${queueId}/actions`, {
        body: { action: "checkin", counterId, tokenId: verified.id },
      });
      toast.success(res.message);
      await onCheckedIn();
      onClose();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setCheckingIn(false);
    }
  };

  const resetForNextScan = () => {
    setVerified(null);
    setVerifyError(null);
    setManualCode("");
    void startCamera();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Scan Visitor Token Pass"
      description="Scan a customer's per-token QR code or type their token code to verify and check them in."
    >
      <div className="space-y-5">
        {!verified ? (
          <>
            {/* Camera Viewport */}
            <div className="overflow-hidden rounded-2xl bg-slate-950 ring-1 ring-slate-200 dark:ring-slate-800">
              <div id={READER_ID} className={cameraState === "running" || cameraState === "starting" ? "min-h-[260px]" : "hidden"} />
              {cameraState === "starting" && (
                <div className="flex items-center justify-center gap-2 py-4 text-xs text-slate-300">
                  <Loader2 className="size-4 animate-spin" /> Starting camera…
                </div>
              )}
              {cameraState === "error" && (
                <div className="flex flex-col items-center justify-center px-6 py-8 text-center text-slate-200">
                  <CameraOff className="size-8 text-amber-400" />
                  <p className="mt-3 text-sm font-semibold">Camera unavailable</p>
                  <p className="mt-1 max-w-sm text-xs text-slate-400">{cameraError}</p>
                  <button type="button" onClick={() => void startCamera()} className="btn btn-secondary btn-sm mt-4">
                    <Camera className="size-3.5" /> Retry Camera
                  </button>
                </div>
              )}
            </div>

            {verifyError && (
              <div className="flex items-start gap-2.5 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700 ring-1 ring-rose-200 dark:bg-rose-500/10 dark:text-rose-300 dark:ring-rose-500/30">
                <ShieldAlert className="mt-0.5 size-4 shrink-0" />
                <span>{verifyError}</span>
              </div>
            )}

            {/* Manual Fallback */}
            <form onSubmit={submitManual} className="space-y-2">
              <label className="label flex items-center gap-1.5 text-xs uppercase tracking-wider text-slate-500">
                <Keyboard className="size-3.5" /> Manual Token Code Fallback
              </label>
              <div className="flex gap-2">
                <input
                  value={manualCode}
                  onChange={(e) => setManualCode(e.target.value.toUpperCase())}
                  placeholder="e.g. A-012"
                  className="input font-mono uppercase"
                />
                <button type="submit" disabled={verifying || !manualCode.trim()} className="btn btn-primary shrink-0">
                  {verifying ? <Loader2 className="size-4 animate-spin" /> : <Search className="size-4" />}
                  Verify
                </button>
              </div>
            </form>
          </>
        ) : (
          /* Verified Token Card */
          <div className="space-y-4">
            <div className="rounded-2xl bg-emerald-50/70 p-5 ring-1 ring-emerald-200 dark:bg-emerald-500/10 dark:ring-emerald-500/30">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-bold tracking-wider text-emerald-700 uppercase dark:text-emerald-300">
                    Verified Pass
                  </p>
                  <p className="mt-1 font-mono text-4xl font-black tracking-tight text-slate-900 dark:text-white">
                    {verified.code}
                  </p>
                </div>
                <div className="flex flex-col items-end gap-1.5">
                  <StatusBadge status={verified.status} />
                  {verified.isPriority && <PriorityBadge />}
                </div>
              </div>

              <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-emerald-200/70 pt-4 text-xs dark:border-emerald-500/20">
                <div>
                  <dt className="text-slate-500 dark:text-slate-400">Visitor</dt>
                  <dd className="mt-0.5 font-semibold text-slate-900 dark:text-white">
                    {verified.customerName || "Walk-in / Anonymous"}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500 dark:text-slate-400">Phone</dt>
                  <dd className="mt-0.5 font-mono text-slate-800 dark:text-slate-200">
                    {verified.customerPhone || "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500 dark:text-slate-400">Issued At</dt>
                  <dd className="mt-0.5 font-semibold">{formatClock(verified.issuedAt)}</dd>
                </div>
                <div>
                  <dt className="text-slate-500 dark:text-slate-400">Position / Counter</dt>
                  <dd className="mt-0.5 font-semibold">
                    {verified.counterName ?? (verified.ahead != null ? `${verified.ahead} ahead` : "—")}
                  </dd>
                </div>
              </dl>
            </div>

            {!counterId && (
              <p className="text-xs text-amber-600 dark:text-amber-400">
                Select an active counter on the desk before checking in a visitor.
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <button type="button" onClick={resetForNextScan} className="btn btn-secondary">
                <RefreshCw className="size-4" /> Scan Another
              </button>
              <button
                type="button"
                disabled={!counterId || checkingIn}
                onClick={checkInNow}
                className="btn btn-success"
              >
                {checkingIn ? <Loader2 className="size-4 animate-spin" /> : <CheckCircle2 className="size-4" />}
                Check In &amp; Serve at {counterName ?? "Counter"}
              </button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
