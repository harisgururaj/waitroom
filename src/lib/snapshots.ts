import { prisma } from "./prisma";
import { getAppTimeZone, iso, todayServiceDate } from "./time";
import { ACTIVE_STATUSES, WAITING_ORDER, effectiveServiceSeconds, estimateWaitMinutes, peopleAhead } from "./queue-engine";
import { summarizeTokens } from "./stats";

/**
 * Read models for the polling endpoints. Every value is JSON-serialisable
 * (dates are ISO strings) so server components and route handlers share shapes.
 */

// ---------------------------------------------------------------------------
// Public queue (join page + lobby TV). Never exposes token ids, names or secrets.
// ---------------------------------------------------------------------------

export async function getPublicQueueSnapshot(workspaceSlug: string, queueSlug: string) {
  const queue = await prisma.queue.findFirst({
    where: { slug: queueSlug, workspace: { slug: workspaceSlug } },
    include: {
      workspace: { select: { name: true, slug: true, category: true, description: true } },
      counters: {
        orderBy: { createdAt: "asc" },
        include: {
          activeToken: { select: { code: true, status: true, announcedAt: true, recallCount: true, calledAt: true } },
        },
      },
    },
  });
  if (!queue) return null;

  const serviceDate = todayServiceDate();
  const [waitingCount, nextWaiting, recentCalled, serviceSecs] = await Promise.all([
    prisma.token.count({ where: { queueId: queue.id, serviceDate, status: "WAITING" } }),
    prisma.token.findMany({
      where: { queueId: queue.id, serviceDate, status: "WAITING" },
      orderBy: WAITING_ORDER,
      take: 6,
      select: { code: true, isPriority: true },
    }),
    prisma.token.findMany({
      where: { queueId: queue.id, serviceDate, calledAt: { not: null } },
      orderBy: { calledAt: "desc" },
      take: 6,
      select: { code: true, status: true, calledAt: true, counter: { select: { name: true } } },
    }),
    effectiveServiceSeconds(queue.id, queue.avgServiceMins),
  ]);

  const openCounters = queue.counters.filter((c) => c.status === "OPEN").length;
  const breakCounters = queue.counters.filter((c) => c.status === "BREAK").length;
  const closedCounters = queue.counters.filter((c) => c.status === "CLOSED").length;
  const activeCalls = queue.counters
    .filter((c) => c.activeToken && ACTIVE_STATUSES.includes(c.activeToken.status))
    .map((c) => ({
      code: c.activeToken!.code,
      status: c.activeToken!.status,
      counterName: c.name,
      announcedAt: iso(c.activeToken!.announcedAt ?? c.activeToken!.calledAt),
      recallCount: c.activeToken!.recallCount,
    }))
    .sort((a, b) => (b.announcedAt ?? "").localeCompare(a.announcedAt ?? ""));

  const nowServing = activeCalls[0] ?? null;

  return {
    workspace: queue.workspace,
    queue: {
      name: queue.name,
      slug: queue.slug,
      prefix: queue.prefix,
      isActive: queue.isActive,
      avgServiceMins: queue.avgServiceMins,
    },
    counters: queue.counters.map((c) => ({
      id: c.id,
      name: c.name,
      status: c.status,
      currentCode: c.activeToken && ACTIVE_STATUSES.includes(c.activeToken.status) ? c.activeToken.code : null,
    })),
    openCounters,
    breakCounters,
    closedCounters,
    waitingCount,
    estWaitMins: estimateWaitMinutes(waitingCount, serviceSecs, openCounters),
    nowServing,
    activeCalls,
    recentCalled: recentCalled
      .filter((t) => t.code !== nowServing?.code)
      .slice(0, 4)
      .map((t) => ({ code: t.code, status: t.status, counterName: t.counter?.name ?? null, calledAt: iso(t.calledAt) })),
    nextWaiting,
  };
}

export type PublicQueueSnapshot = NonNullable<Awaited<ReturnType<typeof getPublicQueueSnapshot>>>;

// ---------------------------------------------------------------------------
// Public token tracker (capability URL: whoever holds the token id).
// ---------------------------------------------------------------------------

export async function getPublicTokenSnapshot(tokenId: string) {
  const token = await prisma.token.findUnique({
    where: { id: tokenId },
    include: {
      counter: { select: { id: true, name: true, status: true } },
      queue: {
        include: {
          workspace: { select: { name: true, slug: true } },
          counters: {
            orderBy: { createdAt: "asc" },
            include: { activeToken: { select: { code: true, status: true } } },
          },
        },
      },
    },
  });
  if (!token) return null;

  const { queue } = token;
  const openCounters = queue.counters.filter((c) => c.status === "OPEN").length;
  const breakCounters = queue.counters.filter((c) => c.status === "BREAK").length;
  const closedCounters = queue.counters.filter((c) => c.status === "CLOSED").length;
  let ahead: number | null = null;
  let behind: number | null = null;
  let estWaitMins: number | null = null;

  if (token.status === "WAITING") {
    const [a, total, serviceSecs] = await Promise.all([
      peopleAhead(token),
      prisma.token.count({ where: { queueId: token.queueId, serviceDate: token.serviceDate, status: "WAITING" } }),
      effectiveServiceSeconds(queue.id, queue.avgServiceMins),
    ]);
    ahead = a;
    behind = Math.max(0, total - a - 1);
    estWaitMins = estimateWaitMinutes(a, serviceSecs, openCounters);
  }

  return {
    token: {
      id: token.id,
      code: token.code,
      qrSecret: token.qrSecret,
      status: token.status,
      isPriority: token.isPriority,
      customerName: token.customerName,
      serviceDate: token.serviceDate,
      isToday: token.serviceDate === todayServiceDate(),
      issuedAt: iso(token.issuedAt),
      calledAt: iso(token.calledAt),
      completedAt: iso(token.completedAt),
      announcedAt: iso(token.announcedAt),
      recallCount: token.recallCount,
      counterId: token.counter?.id ?? null,
      counterName: token.counter?.name ?? null,
      counterStatus: token.counter?.status ?? null,
    },
    queue: {
      name: queue.name,
      slug: queue.slug,
      workspaceName: queue.workspace.name,
      workspaceSlug: queue.workspace.slug,
    },
    ahead,
    behind,
    estWaitMins,
    counters: queue.counters.map((c) => ({ id: c.id, name: c.name, status: c.status })),
    openCounters,
    breakCounters,
    closedCounters,
    nowServing: queue.counters
      .filter((c) => c.activeToken && ACTIVE_STATUSES.includes(c.activeToken.status))
      .map((c) => ({ counterName: c.name, code: c.activeToken!.code })),
  };
}

export type PublicTokenSnapshot = NonNullable<Awaited<ReturnType<typeof getPublicTokenSnapshot>>>;

// ---------------------------------------------------------------------------
// Staff desk (admin only — caller must verify ownership first).
// ---------------------------------------------------------------------------

const deskTokenSelect = {
  id: true,
  code: true,
  status: true,
  customerName: true,
  customerPhone: true,
  isPriority: true,
  issuedAt: true,
  calledAt: true,
  servedAt: true,
  completedAt: true,
  recallCount: true,
  waitSeconds: true,
  serviceSeconds: true,
  counter: { select: { name: true } },
} as const;

type DeskTokenRow = {
  id: string;
  code: string;
  status: string;
  customerName: string | null;
  customerPhone: string | null;
  isPriority: boolean;
  issuedAt: Date;
  calledAt: Date | null;
  servedAt: Date | null;
  completedAt: Date | null;
  recallCount: number;
  waitSeconds: number | null;
  serviceSeconds: number | null;
  counter: { name: string } | null;
};

function serializeDeskToken(t: DeskTokenRow) {
  return {
    id: t.id,
    code: t.code,
    status: t.status,
    customerName: t.customerName,
    customerPhone: t.customerPhone,
    isPriority: t.isPriority,
    issuedAt: iso(t.issuedAt)!,
    calledAt: iso(t.calledAt),
    servedAt: iso(t.servedAt),
    completedAt: iso(t.completedAt),
    recallCount: t.recallCount,
    waitSeconds: t.waitSeconds,
    serviceSeconds: t.serviceSeconds,
    counterName: t.counter?.name ?? null,
  };
}

export type DeskToken = ReturnType<typeof serializeDeskToken>;

export async function getDeskSnapshot(queueId: string) {
  const serviceDate = todayServiceDate();
  const queue = await prisma.queue.findUniqueOrThrow({
    where: { id: queueId },
    include: {
      workspace: { select: { name: true, slug: true } },
      counters: { orderBy: { createdAt: "asc" }, include: { activeToken: { select: deskTokenSelect } } },
    },
  });

  const [waiting, parked, recent, todayRows] = await Promise.all([
    prisma.token.findMany({
      where: { queueId, serviceDate, status: "WAITING" },
      orderBy: WAITING_ORDER,
      take: 50,
      select: deskTokenSelect,
    }),
    prisma.token.findMany({
      where: { queueId, serviceDate, status: { in: ["HOLD", "SKIPPED"] } },
      orderBy: { issuedAt: "asc" },
      select: deskTokenSelect,
    }),
    prisma.token.findMany({
      where: { queueId, serviceDate, status: { in: ["SERVED", "CANCELED"] } },
      orderBy: [{ completedAt: "desc" }, { issuedAt: "desc" }],
      take: 8,
      select: deskTokenSelect,
    }),
    prisma.token.findMany({
      where: { queueId, serviceDate },
      select: { status: true, waitSeconds: true, serviceSeconds: true, issuedAt: true },
    }),
  ]);

  const summary = summarizeTokens(todayRows, getAppTimeZone());

  return {
    serviceDate,
    queue: {
      id: queue.id,
      name: queue.name,
      slug: queue.slug,
      prefix: queue.prefix,
      isActive: queue.isActive,
      avgServiceMins: queue.avgServiceMins,
      workspaceName: queue.workspace.name,
      workspaceSlug: queue.workspace.slug,
    },
    counters: queue.counters.map((c) => ({
      id: c.id,
      name: c.name,
      status: c.status,
      activeToken:
        c.activeToken && ACTIVE_STATUSES.includes(c.activeToken.status as (typeof ACTIVE_STATUSES)[number])
          ? serializeDeskToken(c.activeToken)
          : null,
    })),
    waiting: waiting.map(serializeDeskToken),
    parked: parked.map(serializeDeskToken),
    recent: recent.map(serializeDeskToken),
    stats: {
      total: summary.total,
      waiting: summary.waiting,
      served: summary.served,
      canceled: summary.canceled,
      skipped: summary.skipped,
      avgWaitSeconds: summary.avgWaitSeconds,
      avgServiceSeconds: summary.avgServiceSeconds,
    },
  };
}

export type DeskSnapshot = Awaited<ReturnType<typeof getDeskSnapshot>>;
