import { prisma } from "@/lib/prisma";
import { jsonNoStore, parseJson, route } from "@/lib/http";
import { requireAdmin } from "@/lib/auth";
import { getOwnedQueue } from "@/lib/tenancy";
import { counterCreateSchema } from "@/lib/validators";

type Ctx = { params: Promise<{ queueId: string }> };

export const POST = route<Ctx>(async (req, ctx) => {
  const admin = await requireAdmin();
  const { queueId } = await ctx.params;
  await getOwnedQueue(admin.id, queueId);
  const body = await parseJson(req, counterCreateSchema);
  const counter = await prisma.counter.create({ data: { queueId, name: body.name, status: body.status } });
  return jsonNoStore({ counter }, { status: 201 });
});
