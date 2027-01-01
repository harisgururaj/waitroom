import { ApiError, jsonNoStore, route } from "@/lib/http";
import { getPublicQueueSnapshot } from "@/lib/snapshots";

type Ctx = { params: Promise<{ workspaceSlug: string; queueSlug: string }> };

export const GET = route<Ctx>(async (_req, ctx) => {
  const { workspaceSlug, queueSlug } = await ctx.params;
  const snapshot = await getPublicQueueSnapshot(workspaceSlug, queueSlug);
  if (!snapshot) throw new ApiError(404, "Queue not found");
  return jsonNoStore(snapshot);
});
