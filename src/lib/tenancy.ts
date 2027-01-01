import { prisma } from "./prisma";
import { ApiError } from "./http";

/**
 * Tenant isolation helpers: every admin-scoped lookup goes through the owning Admin id,
 * so a foreign id simply resolves to "not found".
 */

export async function getOwnedWorkspace(adminId: string, workspaceId: string) {
  const workspace = await prisma.workspace.findFirst({ where: { id: workspaceId, adminId } });
  if (!workspace) throw new ApiError(404, "Workspace not found");
  return workspace;
}

export async function getOwnedQueue(adminId: string, queueId: string) {
  const queue = await prisma.queue.findFirst({
    where: { id: queueId, workspace: { adminId } },
    include: { workspace: { select: { id: true, name: true, slug: true, category: true } } },
  });
  if (!queue) throw new ApiError(404, "Queue not found");
  return queue;
}

export async function getOwnedCounter(adminId: string, counterId: string) {
  const counter = await prisma.counter.findFirst({
    where: { id: counterId, queue: { workspace: { adminId } } },
    include: { activeToken: true },
  });
  if (!counter) throw new ApiError(404, "Counter not found");
  return counter;
}
