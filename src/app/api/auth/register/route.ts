import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { ApiError, clientIp, jsonNoStore, parseJson, route } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";
import { registerSchema } from "@/lib/validators";
import { uniqueWorkspaceSlug, slugify } from "@/lib/slug";
import { startSession } from "@/lib/auth";

export const POST = route(async (req) => {
  rateLimit(`register:${clientIp(req)}`, 10, 60 * 60 * 1000, "Too many sign-ups from this network. Try again later.");
  const body = await parseJson(req, registerSchema);

  const exists = await prisma.admin.findUnique({ where: { email: body.email }, select: { id: true } });
  if (exists) throw new ApiError(409, "An account with this email already exists. Try signing in.");

  const passwordHash = await bcrypt.hash(body.password, 12);
  const slug = await uniqueWorkspaceSlug(body.workspaceName);

  // Admin + first Workspace + default Queue + default Counter in one nested write.
  const admin = await prisma.admin.create({
    data: {
      name: body.name,
      email: body.email,
      passwordHash,
      workspaces: {
        create: {
          name: body.workspaceName,
          slug,
          category: body.category,
          queues: {
            create: {
              name: body.queueName,
              slug: slugify(body.queueName),
              prefix: body.prefix,
              counters: { create: { name: "Counter 1" } },
            },
          },
        },
      },
    },
    select: { id: true, name: true, email: true },
  });

  await startSession(admin.id);
  return jsonNoStore({ admin }, { status: 201 });
});
