import { prisma } from "@/lib/prisma";
import { jsonNoStore, parseJson, route } from "@/lib/http";
import { requireAdmin } from "@/lib/auth";
import { getOwnedQueue } from "@/lib/tenancy";
import { queueUpdateSchema } from "@/lib/validators";
import { uniqueQueueSlug } from "@/lib/slug";

type Ctx = { params: Promise<{ queueId: string }> };

export const GET = route<Ctx>(async (_req, ctx) => {
  const admin = await requireAdmin();
  const { queueId } = await ctx.params;
  const queue = await getOwnedQueue(admin.id, queueId);
  const counters = await prisma.counter.findMany({ where: { queueId }, orderBy: { createdAt: "asc" } });
  return jsonNoStore({ queue, counters });
});

export const PATCH = route<Ctx>(async (req, ctx) => {
  const admin = await requireAdmin();
  const { queueId } = await ctx.params;
  const existing = await getOwnedQueue(admin.id, queueId);
  const body = await parseJson(req, queueUpdateSchema);

  const slug =
    body.name && body.name !== existing.name ? await uniqueQueueSlug(existing.workspaceId, body.name, queueId) : undefined;

  const queue = await prisma.queue.update({
    where: { id: queueId },
    data: {
      ...(body.name !== undefined ? { name: body.name } : {}),
      ...(slug ? { slug } : {}),
      ...(body.prefix !== undefined ? { prefix: body.prefix } : {}),
      ...(body.avgServiceMins !== undefined ? { avgServiceMins: body.avgServiceMins } : {}),
      ...(body.isActive !== undefined ? { isActive: body.isActive } : {}),
    },
  });
  return jsonNoStore({ queue });
});

export const DELETE = route<Ctx>(async (_req, ctx) => {
  const admin = await requireAdmin();
  const { queueId } = await ctx.params;
  await getOwnedQueue(admin.id, queueId);
  await prisma.queue.delete({ where: { id: queueId } });
  return jsonNoStore({ ok: true });
});
