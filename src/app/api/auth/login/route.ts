import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { ApiError, clientIp, jsonNoStore, parseJson, route } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";
import { loginSchema } from "@/lib/validators";
import { startSession } from "@/lib/auth";

// Pre-computed hash used when the email doesn't exist, so response timing doesn't leak accounts.
let dummyHash: string | null = null;
function getDummyHash() {
  dummyHash ??= bcrypt.hashSync("waitroom-timing-equaliser", 12);
  return dummyHash;
}

export const POST = route(async (req) => {
  rateLimit(`login:${clientIp(req)}`, 15, 10 * 60 * 1000, "Too many login attempts. Please wait a few minutes.");
  const body = await parseJson(req, loginSchema);

  const admin = await prisma.admin.findUnique({ where: { email: body.email } });
  const ok = await bcrypt.compare(body.password, admin?.passwordHash ?? getDummyHash());
  if (!admin || !ok) throw new ApiError(401, "Invalid email or password");

  await startSession(admin.id);
  return jsonNoStore({ admin: { id: admin.id, name: admin.name, email: admin.email } });
});
