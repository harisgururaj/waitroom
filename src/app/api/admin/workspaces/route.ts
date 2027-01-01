import { prisma } from "@/lib/prisma";
import { jsonNoStore, parseJson, route } from "@/lib/http";
import { requireAdmin } from "@/lib/auth";
import { workspaceCreateSchema } from "@/lib/validators";
import { uniqueWorkspaceSlug } from "@/lib/slug";
import { getAdminWorkspaces } from "@/lib/admin-data";

export const GET = route(async () => {
  const admin = await requireAdmin();
  return jsonNoStore({ workspaces: await getAdminWorkspaces(admin.id) });
});

export const POST = route(async (req) => {
  const admin = await requireAdmin();
  const body = await parseJson(req, workspaceCreateSchema);
  const slug = await uniqueWorkspaceSlug(body.name);
  const workspace = await prisma.workspace.create({
    data: {
      adminId: admin.id,
      name: body.name,
      slug,
      category: body.category,
      description: body.description,
      ...(body.createDefaultQueue
        ? {
            queues: {
              create: { name: "General", slug: "general", prefix: "A", counters: { create: { name: "Counter 1" } } },
            },
          }
        : {}),
    },
  });
  return jsonNoStore({ workspace }, { status: 201 });
});
