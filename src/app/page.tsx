import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  Clock,
  Monitor,
  QrCode,
  ScanLine,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Users,
} from "lucide-react";
import { Logo } from "@/components/Logo";
import { ThemeToggle } from "@/components/ThemeToggle";
import { getCurrentAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const FEATURES = [
  {
    icon: QrCode,
    title: "Scan-to-Join Posters",
    desc: "Print a crisp QR poster for any desk. Visitors scan with their phone camera and get a live digital token—no app install or login.",
  },
  {
    icon: Smartphone,
    title: "Live Mobile Tracker",
    desc: "Real-time position, estimated wait, gentle chimes when 2 spots away, plus self-service Step Back or Cancel.",
  },
  {
    icon: ScanLine,
    title: "One-Tap Staff Desk & QR Scanner",
    desc: "Keyboard shortcuts (N, R, S, H), priority handling, walk-in ticketing, and built-in webcam QR verification with manual fallback.",
  },
  {
    icon: Monitor,
    title: "High-Contrast Lobby TV",
    desc: "Full-screen dark display for waiting rooms with automatic browser Text-to-Speech announcements on every call or recall.",
  },
  {
    icon: BarChart3,
    title: "Daily Logs & CSV Reports",
    desc: "Inspect any service date, filter by status or customer, view peak-hour bar charts, and export clean CSVs in one click.",
  },
  {
    icon: ShieldCheck,
    title: "Strict Multi-Tenant Isolation",
    desc: "Manage multiple clinics, college offices, canteens, or salons under one account with isolated queues, counters, and anti-spoof QR tokens.",
  },
];

export default async function LandingPage() {
  const [admin, demoWorkspace] = await Promise.all([
    getCurrentAdmin(),
    prisma.workspace.findFirst({
      where: { slug: { startsWith: "city-care-clinic" } },
      include: { queues: { orderBy: { createdAt: "asc" }, take: 2 } },
    }),
  ]);

  const demoSlug = demoWorkspace?.slug ?? "city-care-clinic";
  const demoQueueSlug = demoWorkspace?.queues[0]?.slug ?? "general-opd";

  return (
    <div className="flex min-h-dvh flex-col">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/80 backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-950/80">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Logo />
          <div className="flex items-center gap-2 sm:gap-3">
            <ThemeToggle />
            {admin ? (
              <Link href="/dashboard" className="btn btn-primary btn-sm sm:px-4 sm:py-2 sm:text-sm">
                Go to Dashboard <ArrowRight className="size-4" />
              </Link>
            ) : (
              <>
                <Link href="/login" className="btn btn-ghost btn-sm sm:px-4 sm:py-2 sm:text-sm">
                  Admin Login
                </Link>
                <Link href="/register" className="btn btn-primary btn-sm sm:px-4 sm:py-2 sm:text-sm">
                  Create Workspace
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero */}
      <main className="flex-1">
        <section className="relative overflow-hidden py-16 sm:py-24">
          <div className="pointer-events-none absolute inset-x-0 -top-24 -z-10 flex justify-center">
            <div className="h-72 w-[42rem] rounded-full bg-indigo-500/15 blur-3xl dark:bg-indigo-500/20" />
          </div>
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="mx-auto max-w-3xl text-center">
              <span className="pill mb-6 bg-indigo-50 text-indigo-700 ring-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-300 dark:ring-indigo-500/30">
                <Sparkles className="size-3.5" /> Multi-Tenant Live Queue &amp; Token OS
              </span>
              <h1 className="text-4xl font-extrabold tracking-tight text-slate-900 sm:text-6xl dark:text-white">
                Turn crowded waiting rooms into calm, live digital queues.
              </h1>
              <p className="mt-6 text-lg leading-relaxed text-slate-600 dark:text-slate-300">
                Built for clinics, college offices, canteens, salons, and service desks. Visitors scan a QR code to
                join from their phone while staff call, scan, and announce tokens in real time.
              </p>

              <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
                <Link href="/register" className="btn btn-primary btn-lg">
                  Create Your Workspace <ArrowRight className="size-5" />
                </Link>
                <Link href="/login" className="btn btn-secondary btn-lg">
                  Admin Login
                </Link>
                <Link
                  href={`/q/${demoSlug}/${demoQueueSlug}`}
                  className="btn btn-ghost btn-lg text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-500/10"
                >
                  Try Live Demo
                </Link>
              </div>
            </div>

            {/* Live Demo Preview Strip */}
            <div className="card mx-auto mt-14 max-w-4xl p-6 sm:p-8">
              <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-center dark:border-slate-800">
                <div>
                  <p className="text-xs font-bold tracking-wider text-indigo-600 uppercase dark:text-indigo-400">
                    Seeded Interactive Demo
                  </p>
                  <h2 className="mt-1 text-xl font-bold">{demoWorkspace?.name ?? "City Care Clinic"}</h2>
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    Test the customer flow, lobby TV display, or log in as{" "}
                    <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs dark:bg-slate-800">
                      admin@waitroom.demo
                    </code>{" "}
                    /{" "}
                    <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs dark:bg-slate-800">
                      demo1234
                    </code>
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Link href={`/q/${demoSlug}/${demoQueueSlug}`} className="btn btn-primary btn-sm">
                    <Smartphone className="size-4" /> Customer Join
                  </Link>
                  <Link href={`/tv/${demoSlug}/${demoQueueSlug}`} className="btn btn-secondary btn-sm">
                    <Monitor className="size-4" /> Lobby TV
                  </Link>
                  <Link href="/login" className="btn btn-secondary btn-sm">
                    <Users className="size-4" /> Admin Desk
                  </Link>
                </div>
              </div>

              <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="rounded-xl bg-slate-50 p-4 dark:bg-slate-800/60">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
                    <QrCode className="size-4 text-indigo-500" /> Step 1 · Join
                  </div>
                  <p className="mt-1.5 text-sm font-medium">
                    Visitor scans the desk QR poster and gets an instant token pass like <strong className="font-mono">A-014</strong>.
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 p-4 dark:bg-slate-800/60">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
                    <Clock className="size-4 text-amber-500" /> Step 2 · Track
                  </div>
                  <p className="mt-1.5 text-sm font-medium">
                    Phone chimes when 2 spots away and when called; TV announces the token out loud.
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 p-4 dark:bg-slate-800/60">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
                    <ScanLine className="size-4 text-emerald-500" /> Step 3 · Verify
                  </div>
                  <p className="mt-1.5 text-sm font-medium">
                    Staff press <kbd className="kbd">N</kbd> or scan the visitor&apos;s QR pass to check in and log exact wait &amp; service times.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Feature Grid */}
        <section className="border-t border-slate-200/80 bg-white py-16 sm:py-20 dark:border-slate-800/80 dark:bg-slate-900/40">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="max-w-2xl">
              <h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
                Everything a busy front desk needs, out of the box.
              </h2>
              <p className="mt-2 text-slate-600 dark:text-slate-400">
                Runs 100% locally with SQLite and zero external auth or push services required.
              </p>
            </div>
            <div className="mt-10 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map((f) => {
                const Icon = f.icon;
                return (
                  <div key={f.title} className="card p-6">
                    <div className="grid size-10 place-items-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400">
                      <Icon className="size-5" />
                    </div>
                    <h3 className="mt-4 text-base font-bold">{f.title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">{f.desc}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200/80 py-8 text-center text-sm text-slate-500 dark:border-slate-800/80 dark:text-slate-400">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 sm:flex-row sm:px-6">
          <p>WaitRoom — Multi-Tenant Live Queue &amp; Token OS</p>
          <div className="flex items-center gap-4">
            <Link href="/register" className="hover:text-indigo-600 dark:hover:text-indigo-400">
              Create Workspace
            </Link>
            <Link href="/login" className="hover:text-indigo-600 dark:hover:text-indigo-400">
              Admin Login
            </Link>
            <Link href={`/q/${demoSlug}/${demoQueueSlug}`} className="hover:text-indigo-600 dark:hover:text-indigo-400">
              Live Demo
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
