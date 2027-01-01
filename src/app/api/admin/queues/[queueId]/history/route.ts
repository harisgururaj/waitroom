import { jsonNoStore, route } from "@/lib/http";
import { requireAdmin } from "@/lib/auth";
import { getOwnedQueue } from "@/lib/tenancy";
import { getHistory, parseHistoryFilter } from "@/lib/history";
import { iso } from "@/lib/time";

type Ctx = { params: Promise<{ queueId: string }> };

export const GET = route<Ctx>(async (req, ctx) => {
  const admin = await requireAdmin();
  const { queueId } = await ctx.params;
  await getOwnedQueue(admin.id, queueId);
  const filter = parseHistoryFilter(new URL(req.url));
  const { tokens, summary } = await getHistory(queueId, filter);

  return jsonNoStore({
    filter,
    summary,
    tokens: tokens.map((t) => ({
      id: t.id,
      number: t.number,
      code: t.code,
      customerName: t.customerName,
      customerPhone: t.customerPhone,
      isPriority: t.isPriority,
      status: t.status,
      counterName: t.counter?.name ?? null,
      issuedAt: iso(t.issuedAt),
      calledAt: iso(t.calledAt),
      completedAt: iso(t.completedAt),
      waitSeconds: t.waitSeconds,
      serviceSeconds: t.serviceSeconds,
    })),
  });
});
