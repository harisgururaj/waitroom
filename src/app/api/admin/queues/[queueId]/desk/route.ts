import { jsonNoStore, route } from "@/lib/http";
import { requireAdmin } from "@/lib/auth";
import { getOwnedQueue } from "@/lib/tenancy";
import { getDeskSnapshot } from "@/lib/snapshots";

type Ctx = { params: Promise<{ queueId: string }> };

export const GET = route<Ctx>(async (_req, ctx) => {
  const admin = await requireAdmin();
  const { queueId } = await ctx.params;
  await getOwnedQueue(admin.id, queueId);
  return jsonNoStore(await getDeskSnapshot(queueId));
});
