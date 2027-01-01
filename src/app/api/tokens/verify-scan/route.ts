import { prisma } from "@/lib/prisma";
import { ApiError, jsonNoStore, parseJson, route } from "@/lib/http";
import { requireAdmin } from "@/lib/auth";
import { getOwnedCounter, getOwnedQueue } from "@/lib/tenancy";
import { verifyScanSchema } from "@/lib/validators";
import { normalizeTokenCode, peopleAhead } from "@/lib/queue-engine";
import { iso, todayServiceDate } from "@/lib/time";

const UUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

/**
 * Staff scanner endpoint. Resolves a per-token QR pass (qrSecret) or a typed token
 * code, strictly within the signed-in admin's own queue.
 */
export const POST = route(async (req) => {
  const admin = await requireAdmin();
  const body = await parseJson(req, verifyScanSchema);
  const queue = await getOwnedQueue(admin.id, body.queueId);
  if (body.counterId) {
    const counter = await getOwnedCounter(admin.id, body.counterId);
    if (counter.queueId !== queue.id) throw new ApiError(400, "Counter does not belong to this queue");
  }

  const include = { counter: { select: { name: true } }, queue: { select: { id: true, name: true } } } as const;
  let token;

  if (body.qrSecret) {
    // Accept a raw secret or any text containing one (e.g. a URL some scanners prepend).
    const secret = body.qrSecret.match(UUID_RE)?.[0];
    if (!secret) throw new ApiError(400, "This QR code is not a WaitRoom token pass.");
    token = await prisma.token.findFirst({
      where: { qrSecret: secret.toLowerCase(), queue: { workspace: { adminId: admin.id } } },
      include,
    });
    if (!token) throw new ApiError(404, "Unknown token pass — it may be forged or from another business.");
  } else {
    const code = normalizeTokenCode(body.code ?? "");
    if (!code) throw new ApiError(400, "Enter a token code like A-012.");
    token = await prisma.token.findFirst({
      where: { queueId: queue.id, code, serviceDate: todayServiceDate() },
      include,
    });
    if (!token) throw new ApiError(404, `No token ${code} was issued in ${queue.name} today.`);
  }

  if (token.queueId !== queue.id) {
    throw new ApiError(409, `This pass belongs to the "${token.queue.name}" queue, not ${queue.name}.`);
  }
  if (token.serviceDate !== todayServiceDate()) {
    throw new ApiError(409, `Token ${token.code} expired — it was issued on ${token.serviceDate}.`);
  }
  if (token.status === "SERVED" || token.status === "CANCELED") {
    throw new ApiError(409, `Token ${token.code} is already ${token.status.toLowerCase()}.`, {
      code: token.code,
      status: token.status,
    });
  }

  const ahead = token.status === "WAITING" ? await peopleAhead(token) : null;

  return jsonNoStore({
    token: {
      id: token.id,
      code: token.code,
      status: token.status,
      customerName: token.customerName,
      customerPhone: token.customerPhone,
      isPriority: token.isPriority,
      issuedAt: iso(token.issuedAt),
      calledAt: iso(token.calledAt),
      counterName: token.counter?.name ?? null,
      ahead,
    },
  });
});
