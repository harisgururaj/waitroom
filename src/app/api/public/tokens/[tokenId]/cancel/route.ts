import { clientIp, jsonNoStore, route } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";
import { cancelTokenByCustomer } from "@/lib/queue-engine";

type Ctx = { params: Promise<{ tokenId: string }> };

export const POST = route<Ctx>(async (req, ctx) => {
  const { tokenId } = await ctx.params;
  rateLimit(`cancel:${clientIp(req)}`, 20, 10 * 60 * 1000);
  return jsonNoStore(await cancelTokenByCustomer(tokenId));
});
