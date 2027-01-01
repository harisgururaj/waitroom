"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2, LogIn, Sparkles } from "lucide-react";
import { api, errorMessage } from "@/lib/api-client";
import { useToast } from "@/components/ui/Toaster";

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const toast = useToast();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await api("/api/auth/login", { body: { email, password } });
      const next = searchParams.get("next");
      const target = next && next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard";
      toast.success("Welcome back!");
      router.push(target);
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const fillDemo = () => {
    setEmail("admin@waitroom.demo");
    setPassword("demo1234");
    setError(null);
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      {error && (
        <div className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700 ring-1 ring-rose-200 dark:bg-rose-500/10 dark:text-rose-300 dark:ring-rose-500/30">
          {error}
        </div>
      )}

      <div>
        <label htmlFor="email" className="label">
          Email address
        </label>
        <input
          id="email"
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@clinic.org"
          className="input"
        />
      </div>

      <div>
        <label htmlFor="password" className="label">
          Password
        </label>
        <input
          id="password"
          type="password"
          required
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="••••••••"
          className="input"
        />
      </div>

      <button type="submit" disabled={busy} className="btn btn-primary w-full">
        {busy ? <Loader2 className="size-4 animate-spin" /> : <LogIn className="size-4" />}
        {busy ? "Signing in…" : "Sign in"}
      </button>

      <div className="rounded-xl bg-slate-50 p-3.5 text-xs text-slate-600 ring-1 ring-slate-200/80 dark:bg-slate-800/50 dark:text-slate-300 dark:ring-slate-700/80">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="font-semibold text-slate-800 dark:text-slate-200">Want to explore the demo?</p>
            <p className="mt-0.5 font-mono text-[11px]">admin@waitroom.demo / demo1234</p>
          </div>
          <button type="button" onClick={fillDemo} className="btn btn-secondary btn-sm shrink-0">
            <Sparkles className="size-3.5" /> Fill Demo
          </button>
        </div>
      </div>

      <p className="pt-2 text-center text-sm text-slate-500 dark:text-slate-400">
        New to WaitRoom?{" "}
        <Link href="/register" className="font-semibold text-indigo-600 hover:underline dark:text-indigo-400">
          Create your workspace
        </Link>
      </p>
    </form>
  );
}
