import { prisma } from "@/lib/prisma";
import { ApiError, clientIp, jsonNoStore, parseJson, route } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";
import { publicJoinSchema } from "@/lib/validators";
import { issueToken } from "@/lib/queue-engine";

export const POST = route(async (req) => {
  const body = await parseJson(req, publicJoinSchema);
  rateLimit(
    `join:${clientIp(req)}:${body.workspaceSlug}/${body.queueSlug}`,
    6,
    10 * 60 * 1000,
    "You've requested several tokens recently. Please wait a few minutes or ask the desk for help.",
  );

  const queue = await prisma.queue.findFirst({
    where: { slug: body.queueSlug, workspace: { slug: body.workspaceSlug } },
    select: { id: true, isActive: true, name: true },
  });
  if (!queue) throw new ApiError(404, "Queue not found");
  if (!queue.isActive) throw new ApiError(403, `${queue.name} is not accepting new tokens right now.`);

  const token = await issueToken({
    queueId: queue.id,
    customerName: body.customerName,
    customerPhone: body.customerPhone,
    isPriority: body.isPriority,
  });
  return jsonNoStore({ id: token.id, code: token.code }, { status: 201 });
});
