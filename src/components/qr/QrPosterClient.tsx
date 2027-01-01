"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import { ArrowLeft, Check, Copy, ExternalLink, Printer, Smartphone } from "lucide-react";
import { useToast } from "@/components/ui/Toaster";

export function QrPosterClient({
  workspaceName,
  queueName,
  prefix,
  joinPath,
  configuredOrigin,
}: {
  workspaceName: string;
  queueName: string;
  prefix: string;
  joinPath: string;
  configuredOrigin: string | null;
}) {
  const toast = useToast();
  const [origin, setOrigin] = useState(configuredOrigin ?? "");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!configuredOrigin && typeof window !== "undefined") {
      setOrigin(window.location.origin);
    }
  }, [configuredOrigin]);

  const fullUrl = origin ? `${origin.replace(/\/$/, "")}${joinPath}` : joinPath;

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopied(true);
      toast.success("Join URL copied");
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Could not copy to clipboard");
    }
  };

  return (
    <div className="space-y-6">
      {/* Screen-only toolbar */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center print:hidden">
        <div>
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-indigo-600 dark:text-slate-400 dark:hover:text-indigo-400"
          >
            <ArrowLeft className="size-3.5" /> Back to Dashboard
          </Link>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight">Printable Queue QR Poster</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Print and place at reception or counter so visitors can scan to join.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={copyLink} className="btn btn-secondary btn-sm">
            {copied ? <Check className="size-4 text-emerald-600" /> : <Copy className="size-4" />}
            {copied ? "Copied" : "Copy Link"}
          </button>
          <Link href={joinPath} target="_blank" className="btn btn-secondary btn-sm">
            <ExternalLink className="size-4" /> Test Join Page
          </Link>
          <button type="button" onClick={() => window.print()} className="btn btn-primary btn-sm">
            <Printer className="size-4" /> Print Poster
          </button>
        </div>
      </div>

      {/* Print-ready A4 Poster */}
      <div className="mx-auto max-w-xl rounded-3xl border-2 border-slate-900 bg-white p-8 text-center text-slate-900 shadow-xl sm:p-12 print:max-w-none print:rounded-none print:border-4 print:shadow-none">
        <div className="inline-flex items-center gap-2 rounded-full bg-indigo-50 px-4 py-1.5 text-xs font-bold tracking-wider text-indigo-700 uppercase">
          <Smartphone className="size-4" /> Scan to Join Live Queue
        </div>

        <h2 className="mt-6 text-3xl font-black tracking-tight sm:text-4xl">{workspaceName}</h2>
        <div className="mt-2 flex items-center justify-center gap-2.5">
          <span className="rounded-lg bg-slate-900 px-2.5 py-1 font-mono text-sm font-bold text-white">
            {prefix}
          </span>
          <p className="text-xl font-bold text-slate-700 sm:text-2xl">{queueName}</p>
        </div>

        <div className="my-8 flex justify-center">
          <div className="rounded-3xl border-4 border-slate-900 bg-white p-6">
            <QRCodeSVG value={fullUrl} size={280} level="H" includeMargin={false} />
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-base font-bold text-slate-900">No app download or login needed</p>
          <p className="text-sm text-slate-600">
            Point your phone camera at the QR code to get your live digital token and wait-time updates.
          </p>
        </div>

        <div className="mt-8 rounded-2xl bg-slate-100 px-4 py-3 font-mono text-xs font-semibold break-all text-slate-700">
          {fullUrl}
        </div>

        <p className="mt-6 text-xs font-semibold tracking-widest text-slate-400 uppercase">Powered by WaitRoom</p>
      </div>
    </div>
  );
}
