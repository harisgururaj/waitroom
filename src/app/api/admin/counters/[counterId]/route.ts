import { prisma } from "@/lib/prisma";
import { jsonNoStore, parseJson, route } from "@/lib/http";
import { requireAdmin } from "@/lib/auth";
import { getOwnedCounter } from "@/lib/tenancy";
import { counterUpdateSchema } from "@/lib/validators";
import { ACTIVE_STATUSES } from "@/lib/queue-engine";

type Ctx = { params: Promise<{ counterId: string }> };

export const PATCH = route<Ctx>(async (req, ctx) => {
  const admin = await requireAdmin();
  const { counterId } = await ctx.params;
  await getOwnedCounter(admin.id, counterId);
  const body = await parseJson(req, counterUpdateSchema);
  const counter = await prisma.counter.update({
    where: { id: counterId },
    data: {
      ...(body.name !== undefined ? { name: body.name } : {}),
      ...(body.status !== undefined ? { status: body.status } : {}),
    },
  });
  return jsonNoStore({ counter });
});

export const DELETE = route<Ctx>(async (_req, ctx) => {
  const admin = await requireAdmin();
  const { counterId } = await ctx.params;
  const counter = await getOwnedCounter(admin.id, counterId);
  await prisma.$transaction(async (tx) => {
    // Don't strand a visitor who was mid-call at this desk: park them on HOLD.
    if (counter.activeToken && ACTIVE_STATUSES.includes(counter.activeToken.status)) {
      await tx.token.update({ where: { id: counter.activeToken.id }, data: { status: "HOLD" } });
    }
    await tx.counter.delete({ where: { id: counterId } });
  });
  return jsonNoStore({ ok: true });
});
