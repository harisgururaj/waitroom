import { prisma } from "@/lib/prisma";
import { jsonNoStore, route } from "@/lib/http";
import { requireAdmin } from "@/lib/auth";
import { getOwnedWorkspace } from "@/lib/tenancy";
import { summarizeTokens } from "@/lib/stats";
import { getAppTimeZone, todayServiceDate } from "@/lib/time";

export const GET = route(async (req) => {
  const admin = await requireAdmin();
  const workspaceId = new URL(req.url).searchParams.get("workspaceId") || undefined;
  if (workspaceId) await getOwnedWorkspace(admin.id, workspaceId);

  const serviceDate = todayServiceDate();
  const rows = await prisma.token.findMany({
    where: {
      serviceDate,
      queue: { workspace: { adminId: admin.id, ...(workspaceId ? { id: workspaceId } : {}) } },
    },
    select: { status: true, waitSeconds: true, serviceSeconds: true, issuedAt: true },
  });

  return jsonNoStore({ serviceDate, summary: summarizeTokens(rows, getAppTimeZone()) });
});
