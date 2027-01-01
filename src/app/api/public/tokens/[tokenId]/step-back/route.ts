import { jsonNoStore, route } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";
import { stepBackToken } from "@/lib/queue-engine";

type Ctx = { params: Promise<{ tokenId: string }> };

export const POST = route<Ctx>(async (_req, ctx) => {
  const { tokenId } = await ctx.params;
  rateLimit(`stepback:${tokenId}`, 5, 30 * 60 * 1000, "You've stepped back several times already — please speak to the desk.");
  return jsonNoStore(await stepBackToken(tokenId, 2));
});
