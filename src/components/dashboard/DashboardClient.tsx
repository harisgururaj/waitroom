"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import {
  Building2,
  CheckCircle2,
  Clock,
  ExternalLink,
  History,
  Monitor,
  Pencil,
  Play,
  Plus,
  QrCode,
  Ticket,
  Trash2,
  Users,
  XCircle,
} from "lucide-react";
import type { AdminWorkspace } from "@/lib/admin-data";
import type { DaySummary } from "@/lib/stats";
import {
  CATEGORY_LABELS,
  COUNTER_STYLES,
  cn,
  formatMinutes,
  type CategoryName,
  type CounterStatusName,
} from "@/lib/format";
import { api, errorMessage } from "@/lib/api-client";
import { usePolling } from "@/hooks/usePolling";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toaster";

type OverviewRes = { serviceDate: string; summary: DaySummary };
type WorkspacesRes = { workspaces: AdminWorkspace[] };

const CATEGORIES = Object.entries(CATEGORY_LABELS) as Array<[CategoryName, string]>;
const COUNTER_STATES: CounterStatusName[] = ["OPEN", "BREAK", "CLOSED"];

export function DashboardClient({
  initialWorkspaces,
  initialOverview,
}: {
  initialWorkspaces: AdminWorkspace[];
  initialOverview: OverviewRes;
}) {
  const toast = useToast();
  const [selectedWsId, setSelectedWsId] = useState<string>("ALL");

  const wsPoll = usePolling<WorkspacesRes>("/api/admin/workspaces", 4000, { workspaces: initialWorkspaces });
  const overviewUrl =
    selectedWsId === "ALL" ? "/api/admin/overview" : `/api/admin/overview?workspaceId=${selectedWsId}`;
  const overviewPoll = usePolling<OverviewRes>(overviewUrl, 4000, initialOverview);

  const workspaces = wsPoll.data?.workspaces ?? initialWorkspaces;
  const overview = overviewPoll.data ?? initialOverview;
  const visibleWorkspaces = selectedWsId === "ALL" ? workspaces : workspaces.filter((w) => w.id === selectedWsId);

  const refreshAll = useCallback(async () => {
    await Promise.all([wsPoll.refresh(), overviewPoll.refresh()]);
  }, [wsPoll, overviewPoll]);

  // ----- Modals state -----
  const [wsModal, setWsModal] = useState<{ mode: "create" | "edit"; ws?: AdminWorkspace } | null>(null);
  const [queueModal, setQueueModal] = useState<{
    mode: "create" | "edit";
    workspaceId: string;
    queue?: AdminWorkspace["queues"][number];
  } | null>(null);
  const [counterModal, setCounterModal] = useState<{
    mode: "create" | "edit";
    queueId: string;
    counter?: AdminWorkspace["queues"][number]["counters"][number];
  } | null>(null);

  // ----- Form state -----
  const [busy, setBusy] = useState(false);

  // Workspace form
  const [wsName, setWsName] = useState("");
  const [wsCategory, setWsCategory] = useState<CategoryName>("CLINIC");
  const [wsDesc, setWsDesc] = useState("");
  const [wsSlug, setWsSlug] = useState("");

  // Queue form
  const [qName, setQName] = useState("");
  const [qPrefix, setQPrefix] = useState("A");
  const [qAvgMins, setQAvgMins] = useState(5);
  const [qActive, setQActive] = useState(true);

  // Counter form
  const [cName, setCName] = useState("");
  const [cStatus, setCStatus] = useState<CounterStatusName>("OPEN");

  const openCreateWs = () => {
    setWsName("");
    setWsCategory("CLINIC");
    setWsDesc("");
    setWsSlug("");
    setWsModal({ mode: "create" });
  };
  const openEditWs = (ws: AdminWorkspace) => {
    setWsName(ws.name);
    setWsCategory(ws.category as CategoryName);
    setWsDesc(ws.description ?? "");
    setWsSlug(ws.slug);
    setWsModal({ mode: "edit", ws });
  };

  const openCreateQueue = (workspaceId: string) => {
    setQName("");
    setQPrefix("A");
    setQAvgMins(5);
    setQActive(true);
    setQueueModal({ mode: "create", workspaceId });
  };
  const openEditQueue = (workspaceId: string, queue: AdminWorkspace["queues"][number]) => {
    setQName(queue.name);
    setQPrefix(queue.prefix);
    setQAvgMins(queue.avgServiceMins);
    setQActive(queue.isActive);
    setQueueModal({ mode: "edit", workspaceId, queue });
  };

  const openCreateCounter = (queueId: string, nextIdx: number) => {
    setCName(`Counter ${nextIdx}`);
    setCStatus("OPEN");
    setCounterModal({ mode: "create", queueId });
  };
  const openEditCounter = (queueId: string, counter: AdminWorkspace["queues"][number]["counters"][number]) => {
    setCName(counter.name);
    setCStatus(counter.status as CounterStatusName);
    setCounterModal({ mode: "edit", queueId, counter });
  };

  // ----- Handlers -----
  const saveWorkspace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!wsModal) return;
    setBusy(true);
    try {
      if (wsModal.mode === "create") {
        await api("/api/admin/workspaces", {
          body: { name: wsName, category: wsCategory, description: wsDesc || null, createDefaultQueue: true },
        });
        toast.success(`Workspace "${wsName}" created`);
      } else if (wsModal.ws) {
        await api(`/api/admin/workspaces/${wsModal.ws.id}`, {
          method: "PATCH",
          body: { name: wsName, category: wsCategory, description: wsDesc || null, slug: wsSlug },
        });
        toast.success("Workspace updated");
      }
      setWsModal(null);
      await refreshAll();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const deleteWorkspace = async (ws: AdminWorkspace) => {
    if (!window.confirm(`Delete "${ws.name}" and all its queues, counters, and token history?`)) return;
    try {
      await api(`/api/admin/workspaces/${ws.id}`, { method: "DELETE" });
      if (selectedWsId === ws.id) setSelectedWsId("ALL");
      toast.success(`Deleted "${ws.name}"`);
      await refreshAll();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const saveQueue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!queueModal) return;
    setBusy(true);
    try {
      if (queueModal.mode === "create") {
        await api(`/api/admin/workspaces/${queueModal.workspaceId}/queues`, {
          body: { name: qName, prefix: qPrefix.toUpperCase(), avgServiceMins: Number(qAvgMins), isActive: qActive },
        });
        toast.success(`Queue "${qName}" created`);
      } else if (queueModal.queue) {
        await api(`/api/admin/queues/${queueModal.queue.id}`, {
          method: "PATCH",
          body: { name: qName, prefix: qPrefix.toUpperCase(), avgServiceMins: Number(qAvgMins), isActive: qActive },
        });
        toast.success("Queue updated");
      }
      setQueueModal(null);
      await refreshAll();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const toggleQueueActive = async (queue: AdminWorkspace["queues"][number]) => {
    try {
      await api(`/api/admin/queues/${queue.id}`, { method: "PATCH", body: { isActive: !queue.isActive } });
      toast.info(queue.isActive ? `${queue.name} paused` : `${queue.name} is now accepting tokens`);
      await refreshAll();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const deleteQueue = async (queue: AdminWorkspace["queues"][number]) => {
    if (!window.confirm(`Delete queue "${queue.name}" and its counters and token history?`)) return;
    try {
      await api(`/api/admin/queues/${queue.id}`, { method: "DELETE" });
      toast.success(`Deleted "${queue.name}"`);
      await refreshAll();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const saveCounter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!counterModal) return;
    setBusy(true);
    try {
      if (counterModal.mode === "create") {
        await api(`/api/admin/queues/${counterModal.queueId}/counters`, { body: { name: cName, status: cStatus } });
        toast.success(`Counter "${cName}" added`);
      } else if (counterModal.counter) {
        await api(`/api/admin/counters/${counterModal.counter.id}`, {
          method: "PATCH",
          body: { name: cName, status: cStatus },
        });
        toast.success("Counter updated");
      }
      setCounterModal(null);
      await refreshAll();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const setCounterStatus = async (counterId: string, status: CounterStatusName) => {
    try {
      await api(`/api/admin/counters/${counterId}`, { method: "PATCH", body: { status } });
      await refreshAll();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const deleteCounter = async (counter: AdminWorkspace["queues"][number]["counters"][number]) => {
    if (!window.confirm(`Remove counter "${counter.name}"? Any active token will be placed on HOLD.`)) return;
    try {
      await api(`/api/admin/counters/${counter.id}`, { method: "DELETE" });
      toast.success(`Removed "${counter.name}"`);
      await refreshAll();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const s = overview.summary;

  return (
    <div className="space-y-8">
      {/* Header + Workspace filter */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Operations Dashboard</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Live overview for <span className="font-mono font-medium">{overview.serviceDate}</span> · updates every 4s
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {workspaces.length > 1 && (
            <select
              value={selectedWsId}
              onChange={(e) => setSelectedWsId(e.target.value)}
              className="input w-auto py-2 pr-8 text-sm"
              aria-label="Filter by workspace"
            >
              <option value="ALL">All Workspaces ({workspaces.length})</option>
              {workspaces.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          )}
          <button type="button" onClick={openCreateWs} className="btn btn-primary">
            <Plus className="size-4" /> New Workspace
          </button>
        </div>
      </div>

      {/* Overview KPI Cards */}
      <section className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <KpiCard icon={Ticket} label="Tokens Today" value={String(s.total)} accent="indigo" />
        <KpiCard icon={Users} label="Currently Waiting" value={String(s.waiting)} accent="sky" />
        <KpiCard icon={CheckCircle2} label="Served Today" value={String(s.served)} accent="emerald" />
        <KpiCard
          icon={XCircle}
          label="Canceled / Skipped"
          value={`${s.canceled} / ${s.skipped}`}
          accent="rose"
        />
        <KpiCard
          icon={Clock}
          label="Avg Wait Time"
          value={formatMinutes(s.avgWaitSeconds)}
          accent="amber"
          className="col-span-2 lg:col-span-1"
        />
      </section>

      {/* Workspaces & Queues */}
      {visibleWorkspaces.length === 0 ? (
        <div className="card p-12 text-center">
          <Building2 className="mx-auto size-10 text-slate-400" />
          <h2 className="mt-4 text-lg font-bold">No workspaces yet</h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Create your first business workspace to generate QR join posters and start serving tokens.
          </p>
          <button type="button" onClick={openCreateWs} className="btn btn-primary mt-5">
            <Plus className="size-4" /> Create Workspace
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          {visibleWorkspaces.map((ws) => (
            <section key={ws.id} className="card overflow-hidden">
              {/* Workspace Header */}
              <div className="flex flex-col justify-between gap-4 border-b border-slate-200/80 bg-slate-50/70 px-5 py-4 sm:flex-row sm:items-center dark:border-slate-800 dark:bg-slate-900/70">
                <div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h2 className="text-lg font-bold">{ws.name}</h2>
                    <span className="pill bg-indigo-50 text-indigo-700 ring-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-300 dark:ring-indigo-500/30">
                      {CATEGORY_LABELS[ws.category as CategoryName] ?? ws.category}
                    </span>
                    <span className="font-mono text-xs text-slate-400">/{ws.slug}</span>
                  </div>
                  {ws.description && (
                    <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{ws.description}</p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" onClick={() => openCreateQueue(ws.id)} className="btn btn-primary btn-sm">
                    <Plus className="size-3.5" /> Add Queue
                  </button>
                  <button type="button" onClick={() => openEditWs(ws)} className="btn btn-secondary btn-sm">
                    <Pencil className="size-3.5" /> Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteWorkspace(ws)}
                    className="btn btn-ghost btn-sm text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10"
                    aria-label={`Delete ${ws.name}`}
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              </div>

              {/* Queues inside workspace */}
              <div className="divide-y divide-slate-200/80 dark:divide-slate-800">
                {ws.queues.length === 0 ? (
                  <div className="p-6 text-center text-sm text-slate-500 dark:text-slate-400">
                    No queues in this workspace yet.{" "}
                    <button
                      type="button"
                      onClick={() => openCreateQueue(ws.id)}
                      className="font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                    >
                      Add your first queue
                    </button>
                  </div>
                ) : (
                  ws.queues.map((q) => (
                    <div key={q.id} className="p-5">
                      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="grid size-8 place-items-center rounded-lg bg-slate-900 font-mono text-xs font-bold text-white dark:bg-indigo-600">
                              {q.prefix}
                            </span>
                            <h3 className="text-base font-bold">{q.name}</h3>
                            <button
                              type="button"
                              onClick={() => toggleQueueActive(q)}
                              className={cn(
                                "pill cursor-pointer transition",
                                q.isActive
                                  ? "bg-emerald-50 text-emerald-700 ring-emerald-200 hover:bg-emerald-100 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30"
                                  : "bg-slate-100 text-slate-600 ring-slate-200 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:ring-slate-700",
                              )}
                              title="Click to toggle accepting new tokens"
                            >
                              {q.isActive ? "Active" : "Paused"}
                            </button>
                            <span className="text-xs text-slate-500 dark:text-slate-400">
                              ~{q.avgServiceMins} min/token
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 dark:text-slate-400">
                            <span>
                              Waiting: <strong className="text-slate-800 dark:text-slate-200">{q.today.waiting}</strong>
                            </span>
                            <span>
                              Served: <strong className="text-slate-800 dark:text-slate-200">{q.today.served}</strong>
                            </span>
                            <span>
                              Total today:{" "}
                              <strong className="text-slate-800 dark:text-slate-200">{q.today.total}</strong>
                            </span>
                          </div>
                        </div>

                        {/* Quick Launch Actions */}
                        <div className="flex flex-wrap items-center gap-2">
                          <Link href={`/dashboard/queues/${q.id}/desk`} className="btn btn-primary btn-sm">
                            <Play className="size-3.5" /> Staff Desk
                          </Link>
                          <Link href={`/dashboard/queues/${q.id}/history`} className="btn btn-secondary btn-sm">
                            <History className="size-3.5" /> History &amp; CSV
                          </Link>
                          <Link href={`/dashboard/queues/${q.id}/qr`} className="btn btn-secondary btn-sm">
                            <QrCode className="size-3.5" /> QR Poster
                          </Link>
                          <Link
                            href={`/tv/${ws.slug}/${q.slug}`}
                            target="_blank"
                            className="btn btn-secondary btn-sm"
                          >
                            <Monitor className="size-3.5" /> TV Mode
                          </Link>
                          <Link
                            href={`/q/${ws.slug}/${q.slug}`}
                            target="_blank"
                            className="btn btn-ghost btn-sm"
                            title="Open customer join page"
                          >
                            <ExternalLink className="size-3.5" /> Join Link
                          </Link>
                          <button
                            type="button"
                            onClick={() => openEditQueue(ws.id, q)}
                            className="btn btn-ghost btn-sm p-1.5"
                            aria-label={`Edit ${q.name}`}
                          >
                            <Pencil className="size-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteQueue(q)}
                            className="btn btn-ghost btn-sm p-1.5 text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10"
                            aria-label={`Delete ${q.name}`}
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Counters strip */}
                      <div className="mt-4 flex flex-wrap items-center gap-2.5">
                        {q.counters.map((c) => {
                          const st = COUNTER_STYLES[c.status as CounterStatusName] ?? COUNTER_STYLES.OPEN;
                          return (
                            <div
                              key={c.id}
                              className="flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs ring-1 ring-slate-200/80 dark:bg-slate-800/60 dark:ring-slate-700/80"
                            >
                              <span className={cn("size-2 rounded-full", st.dot)} />
                              <span className="font-semibold text-slate-800 dark:text-slate-200">{c.name}</span>
                              {c.currentCode && (
                                <span className="rounded bg-indigo-100 px-1.5 py-0.5 font-mono text-[11px] font-bold text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300">
                                  {c.currentCode}
                                </span>
                              )}
                              <div className="ml-1 flex items-center rounded-lg bg-white p-0.5 ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-700">
                                {COUNTER_STATES.map((state) => (
                                  <button
                                    key={state}
                                    type="button"
                                    onClick={() => setCounterStatus(c.id, state)}
                                    className={cn(
                                      "rounded-md px-1.5 py-0.5 text-[10px] font-semibold transition",
                                      c.status === state
                                        ? state === "OPEN"
                                          ? "bg-emerald-600 text-white"
                                          : state === "BREAK"
                                            ? "bg-amber-500 text-white"
                                            : "bg-slate-600 text-white"
                                        : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200",
                                    )}
                                  >
                                    {state}
                                  </button>
                                ))}
                              </div>
                              <button
                                type="button"
                                onClick={() => openEditCounter(q.id, c)}
                                className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                                aria-label={`Edit ${c.name}`}
                              >
                                <Pencil className="size-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => deleteCounter(c)}
                                className="text-slate-400 hover:text-rose-600 dark:hover:text-rose-400"
                                aria-label={`Delete ${c.name}`}
                              >
                                <Trash2 className="size-3" />
                              </button>
                            </div>
                          );
                        })}
                        <button
                          type="button"
                          onClick={() => openCreateCounter(q.id, q.counters.length + 1)}
                          className="inline-flex items-center gap-1 rounded-xl border border-dashed border-slate-300 px-3 py-2 text-xs font-semibold text-slate-600 transition hover:border-indigo-400 hover:text-indigo-600 dark:border-slate-700 dark:text-slate-400 dark:hover:border-indigo-500 dark:hover:text-indigo-400"
                        >
                          <Plus className="size-3.5" /> Add Counter
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* Workspace Modal */}
      <Modal
        open={Boolean(wsModal)}
        onClose={() => setWsModal(null)}
        title={wsModal?.mode === "edit" ? "Edit Workspace" : "New Workspace"}
        description="Each workspace has its own public URL slug, queues, and counters."
      >
        <form onSubmit={saveWorkspace} className="space-y-4">
          <div>
            <label className="label">Business / Organization name</label>
            <input
              required
              value={wsName}
              onChange={(e) => setWsName(e.target.value)}
              placeholder="City Care Clinic"
              className="input"
            />
          </div>
          <div>
            <label className="label">Category</label>
            <select
              value={wsCategory}
              onChange={(e) => setWsCategory(e.target.value as CategoryName)}
              className="input"
            >
              {CATEGORIES.map(([val, label]) => (
                <option key={val} value={val}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          {wsModal?.mode === "edit" && (
            <div>
              <label className="label">Public URL slug</label>
              <input
                required
                value={wsSlug}
                onChange={(e) => setWsSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))}
                className="input font-mono"
              />
            </div>
          )}
          <div>
            <label className="label">Description (optional)</label>
            <textarea
              rows={2}
              value={wsDesc}
              onChange={(e) => setWsDesc(e.target.value)}
              placeholder="Open Mon–Sat, 9 AM – 6 PM"
              className="input"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setWsModal(null)} className="btn btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={busy} className="btn btn-primary">
              {busy ? "Saving…" : wsModal?.mode === "edit" ? "Save changes" : "Create workspace"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Queue Modal */}
      <Modal
        open={Boolean(queueModal)}
        onClose={() => setQueueModal(null)}
        title={queueModal?.mode === "edit" ? "Edit Queue" : "Add Queue"}
        description="Configure the service line prefix and average handling time."
      >
        <form onSubmit={saveQueue} className="space-y-4">
          <div>
            <label className="label">Queue name</label>
            <input
              required
              value={qName}
              onChange={(e) => setQName(e.target.value)}
              placeholder="General OPD"
              className="input"
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="label">Token prefix (1–3 chars)</label>
              <input
                required
                maxLength={3}
                value={qPrefix}
                onChange={(e) => setQPrefix(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
                placeholder="A"
                className="input font-mono uppercase"
              />
            </div>
            <div>
              <label className="label">Avg service mins</label>
              <input
                type="number"
                min={1}
                max={240}
                required
                value={qAvgMins}
                onChange={(e) => setQAvgMins(Number(e.target.value))}
                className="input"
              />
            </div>
          </div>
          <label className="flex cursor-pointer items-center gap-2.5 text-sm">
            <input
              type="checkbox"
              checked={qActive}
              onChange={(e) => setQActive(e.target.checked)}
              className="size-4 rounded accent-indigo-600"
            />
            <span>Accepting new customer tokens</span>
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setQueueModal(null)} className="btn btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={busy} className="btn btn-primary">
              {busy ? "Saving…" : queueModal?.mode === "edit" ? "Save changes" : "Add queue"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Counter Modal */}
      <Modal
        open={Boolean(counterModal)}
        onClose={() => setCounterModal(null)}
        title={counterModal?.mode === "edit" ? "Edit Counter" : "Add Counter"}
        size="sm"
      >
        <form onSubmit={saveCounter} className="space-y-4">
          <div>
            <label className="label">Counter / Desk name</label>
            <input
              required
              value={cName}
              onChange={(e) => setCName(e.target.value)}
              placeholder="Counter 1 · Dr. Rao"
              className="input"
            />
          </div>
          <div>
            <label className="label">Status</label>
            <select
              value={cStatus}
              onChange={(e) => setCStatus(e.target.value as CounterStatusName)}
              className="input"
            >
              <option value="OPEN">OPEN</option>
              <option value="BREAK">BREAK</option>
              <option value="CLOSED">CLOSED</option>
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setCounterModal(null)} className="btn btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={busy} className="btn btn-primary">
              {busy ? "Saving…" : counterModal?.mode === "edit" ? "Save changes" : "Add counter"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

const ACCENTS = {
  indigo: "bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400",
  sky: "bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-400",
  emerald: "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400",
  rose: "bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400",
  amber: "bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400",
};

function KpiCard({
  icon: Icon,
  label,
  value,
  accent,
  className,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
  accent: keyof typeof ACCENTS;
  className?: string;
}) {
  return (
    <div className={cn("card p-4 sm:p-5", className)}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">{label}</span>
        <span className={cn("grid size-8 place-items-center rounded-lg", ACCENTS[accent])}>
          <Icon className="size-4" />
        </span>
      </div>
      <p className="mt-2.5 text-2xl font-extrabold tracking-tight sm:text-3xl">{value}</p>
    </div>
  );
}
