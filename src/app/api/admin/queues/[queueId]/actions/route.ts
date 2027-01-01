import { jsonNoStore, parseJson, route } from "@/lib/http";
import { requireAdmin } from "@/lib/auth";
import { getOwnedQueue } from "@/lib/tenancy";
import { deskActionSchema } from "@/lib/validators";
import {
  callNext,
  cancelTokenByStaff,
  checkInToken,
  holdTokenById,
  markServed,
  parkToken,
  recallToken,
  requeueToken,
  resumeToken,
  startServing,
  type ActionResult,
} from "@/lib/queue-engine";

type Ctx = { params: Promise<{ queueId: string }> };

export const POST = route<Ctx>(async (req, ctx) => {
  const admin = await requireAdmin();
  const { queueId } = await ctx.params;
  await getOwnedQueue(admin.id, queueId);
  const body = await parseJson(req, deskActionSchema);

  let result: ActionResult;
  switch (body.action) {
    case "next":
      result = await callNext(queueId, body.counterId);
      break;
    case "recall":
      result = await recallToken(queueId, body.counterId);
      break;
    case "start":
      result = await startServing(queueId, body.counterId);
      break;
    case "serve":
      result = await markServed(queueId, body.counterId);
      break;
    case "hold":
      result = await parkToken(queueId, body.counterId, "HOLD");
      break;
    case "skip":
      result = await parkToken(queueId, body.counterId, "SKIPPED");
      break;
    case "resume":
      result = await resumeToken(queueId, body.counterId, body.tokenId);
      break;
    case "checkin":
      result = await checkInToken(queueId, body.counterId, body.tokenId);
      break;
    case "holdToken":
      result = await holdTokenById(queueId, body.tokenId);
      break;
    case "requeue":
      result = await requeueToken(queueId, body.tokenId);
      break;
    case "cancel":
      result = await cancelTokenByStaff(queueId, body.tokenId);
      break;
  }
  return jsonNoStore(result);
});
