import { jsonNoStore, parseJson, route } from "@/lib/http";
import { requireAdmin } from "@/lib/auth";
import { getOwnedQueue } from "@/lib/tenancy";
import { walkInSchema } from "@/lib/validators";
import { issueToken } from "@/lib/queue-engine";

type Ctx = { params: Promise<{ queueId: string }> };

export const POST = route<Ctx>(async (req, ctx) => {
  const admin = await requireAdmin();
  const { queueId } = await ctx.params;
  await getOwnedQueue(admin.id, queueId);
  const body = await parseJson(req, walkInSchema);
  const token = await issueToken({ queueId, ...body });
  return jsonNoStore(
    { token: { id: token.id, code: token.code, qrSecret: token.qrSecret, isPriority: token.isPriority, customerName: token.customerName } },
    { status: 201 },
  );
});
