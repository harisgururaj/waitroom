import { prisma } from "@/lib/prisma";
import { ApiError, jsonNoStore, parseJson, route } from "@/lib/http";
import { requireAdmin } from "@/lib/auth";
import { getOwnedWorkspace } from "@/lib/tenancy";
import { workspaceUpdateSchema } from "@/lib/validators";

type Ctx = { params: Promise<{ workspaceId: string }> };

export const PATCH = route<Ctx>(async (req, ctx) => {
  const admin = await requireAdmin();
  const { workspaceId } = await ctx.params;
  await getOwnedWorkspace(admin.id, workspaceId);
  const body = await parseJson(req, workspaceUpdateSchema);

  if (body.slug) {
    const clash = await prisma.workspace.findUnique({ where: { slug: body.slug }, select: { id: true } });
    if (clash && clash.id !== workspaceId) throw new ApiError(409, "That public URL slug is already in use");
  }

  const workspace = await prisma.workspace.update({
    where: { id: workspaceId },
    data: {
      ...(body.name !== undefined ? { name: body.name } : {}),
      ...(body.category !== undefined ? { category: body.category } : {}),
      ...(body.description !== undefined ? { description: body.description } : {}),
      ...(body.slug !== undefined ? { slug: body.slug } : {}),
    },
  });
  return jsonNoStore({ workspace });
});

export const DELETE = route<Ctx>(async (_req, ctx) => {
  const admin = await requireAdmin();
  const { workspaceId } = await ctx.params;
  await getOwnedWorkspace(admin.id, workspaceId);
  await prisma.workspace.delete({ where: { id: workspaceId } });
  return jsonNoStore({ ok: true });
});
