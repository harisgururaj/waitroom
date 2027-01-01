import { ApiError, jsonNoStore, route } from "@/lib/http";
import { getPublicTokenSnapshot } from "@/lib/snapshots";

type Ctx = { params: Promise<{ tokenId: string }> };

export const GET = route<Ctx>(async (_req, ctx) => {
  const { tokenId } = await ctx.params;
  const snapshot = await getPublicTokenSnapshot(tokenId);
  if (!snapshot) throw new ApiError(404, "Token not found");
  return jsonNoStore(snapshot);
});
