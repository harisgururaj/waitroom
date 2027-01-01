"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Loader2 } from "lucide-react";
import { api, errorMessage } from "@/lib/api-client";
import { CATEGORY_LABELS, type CategoryName } from "@/lib/format";
import { useToast } from "@/components/ui/Toaster";

const CATEGORY_LIST = Object.entries(CATEGORY_LABELS) as Array<[CategoryName, string]>;

export function RegisterForm() {
  const router = useRouter();
  const toast = useToast();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [workspaceName, setWorkspaceName] = useState("");
  const [category, setCategory] = useState<CategoryName>("CLINIC");
  const [queueName, setQueueName] = useState("General");
  const [prefix, setPrefix] = useState("A");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await api("/api/auth/register", {
        body: { name, email, password, workspaceName, category, queueName, prefix: prefix.toUpperCase() },
      });
      toast.success("Workspace created! You're ready to issue tokens.");
      router.push("/dashboard");
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      {error && (
        <div className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700 ring-1 ring-rose-200 dark:bg-rose-500/10 dark:text-rose-300 dark:ring-rose-500/30">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="name" className="label">
            Your name
          </label>
          <input
            id="name"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Dr. Ananya Rao"
            className="input"
          />
        </div>
        <div>
          <label htmlFor="email" className="label">
            Work email
          </label>
          <input
            id="email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="ananya@clinic.org"
            className="input"
          />
        </div>
      </div>

      <div>
        <label htmlFor="password" className="label">
          Password
        </label>
        <input
          id="password"
          type="password"
          required
          minLength={8}
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="At least 8 characters"
          className="input"
        />
      </div>

      <hr className="border-slate-200 dark:border-slate-800" />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="workspaceName" className="label">
            Business / Organization
          </label>
          <input
            id="workspaceName"
            required
            value={workspaceName}
            onChange={(e) => setWorkspaceName(e.target.value)}
            placeholder="Sunrise Dental Clinic"
            className="input"
          />
        </div>
        <div>
          <label htmlFor="category" className="label">
            Category
          </label>
          <select
            id="category"
            value={category}
            onChange={(e) => setCategory(e.target.value as CategoryName)}
            className="input"
          >
            {CATEGORY_LIST.map(([val, label]) => (
              <option key={val} value={val}>
                {label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <div className="col-span-2">
          <label htmlFor="queueName" className="label">
            First queue name
          </label>
          <input
            id="queueName"
            required
            value={queueName}
            onChange={(e) => setQueueName(e.target.value)}
            placeholder="General OPD"
            className="input"
          />
        </div>
        <div>
          <label htmlFor="prefix" className="label">
            Token prefix
          </label>
          <input
            id="prefix"
            required
            maxLength={3}
            value={prefix}
            onChange={(e) => setPrefix(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
            placeholder="A"
            className="input font-mono uppercase"
          />
        </div>
      </div>

      <button type="submit" disabled={busy} className="btn btn-primary w-full">
        {busy ? <Loader2 className="size-4 animate-spin" /> : <ArrowRight className="size-4" />}
        {busy ? "Creating workspace…" : "Create workspace & launch"}
      </button>

      <p className="pt-2 text-center text-sm text-slate-500 dark:text-slate-400">
        Already have an account?{" "}
        <Link href="/login" className="font-semibold text-indigo-600 hover:underline dark:text-indigo-400">
          Sign in
        </Link>
      </p>
    </form>
  );
}
