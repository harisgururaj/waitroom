import { prisma } from "@/lib/prisma";
import { todayServiceDate, iso } from "@/lib/time";
import { ACTIVE_STATUSES } from "@/lib/queue-engine";

/** Full tenant-scoped tree for the dashboard builder, with live per-queue counts. */
export async function getAdminWorkspaces(adminId: string) {
  const serviceDate = todayServiceDate();
  const [workspaces, counts] = await Promise.all([
    prisma.workspace.findMany({
      where: { adminId },
      orderBy: { createdAt: "asc" },
      include: {
        queues: {
          orderBy: { createdAt: "asc" },
          include: {
            counters: {
              orderBy: { createdAt: "asc" },
              include: { activeToken: { select: { code: true, status: true } } },
            },
          },
        },
      },
    }),
    prisma.token.groupBy({
      by: ["queueId", "status"],
      where: { serviceDate, queue: { workspace: { adminId } } },
      _count: { _all: true },
    }),
  ]);

  const countFor = (queueId: string, statuses: string[]) =>
    counts.filter((c) => c.queueId === queueId && statuses.includes(c.status)).reduce((n, c) => n + c._count._all, 0);

  return workspaces.map((w) => ({
    id: w.id,
    name: w.name,
    slug: w.slug,
    category: w.category,
    description: w.description,
    createdAt: iso(w.createdAt),
    queues: w.queues.map((q) => ({
      id: q.id,
      name: q.name,
      slug: q.slug,
      prefix: q.prefix,
      avgServiceMins: q.avgServiceMins,
      isActive: q.isActive,
      today: {
        total: countFor(q.id, ["WAITING", "CALLED", "SERVING", "HOLD", "SERVED", "CANCELED", "SKIPPED"]),
        waiting: countFor(q.id, ["WAITING"]),
        served: countFor(q.id, ["SERVED"]),
      },
      counters: q.counters.map((c) => ({
        id: c.id,
        name: c.name,
        status: c.status,
        currentCode: c.activeToken && ACTIVE_STATUSES.includes(c.activeToken.status) ? c.activeToken.code : null,
      })),
    })),
  }));
}

export type AdminWorkspace = Awaited<ReturnType<typeof getAdminWorkspaces>>[number];
