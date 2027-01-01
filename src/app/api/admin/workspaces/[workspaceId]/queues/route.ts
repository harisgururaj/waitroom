import { prisma } from "@/lib/prisma";
import { jsonNoStore, parseJson, route } from "@/lib/http";
import { requireAdmin } from "@/lib/auth";
import { getOwnedWorkspace } from "@/lib/tenancy";
import { queueCreateSchema } from "@/lib/validators";
import { uniqueQueueSlug } from "@/lib/slug";

type Ctx = { params: Promise<{ workspaceId: string }> };

export const POST = route<Ctx>(async (req, ctx) => {
  const admin = await requireAdmin();
  const { workspaceId } = await ctx.params;
  await getOwnedWorkspace(admin.id, workspaceId);
  const body = await parseJson(req, queueCreateSchema);
  const slug = await uniqueQueueSlug(workspaceId, body.name);

  const queue = await prisma.queue.create({
    data: {
      workspaceId,
      name: body.name,
      slug,
      prefix: body.prefix,
      avgServiceMins: body.avgServiceMins,
      isActive: body.isActive,
      counters: { create: { name: "Counter 1" } },
    },
  });
  return jsonNoStore({ queue }, { status: 201 });
});
