import { cookies } from "next/headers";
import { prisma } from "./prisma";
import { ApiError } from "./http";
import { SESSION_COOKIE, SESSION_MAX_AGE_SECONDS, signSession, verifySession } from "./session";

export type SessionAdmin = { id: string; name: string; email: string };

function secureCookie(): boolean {
  if (process.env.COOKIE_SECURE === "false") return false;
  if (process.env.COOKIE_SECURE === "true") return true;
  return process.env.NODE_ENV === "production";
}

export async function startSession(adminId: string) {
  const token = await signSession(adminId);
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: secureCookie(),
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
}

export async function endSession() {
  const jar = await cookies();
  jar.set(SESSION_COOKIE, "", { httpOnly: true, sameSite: "lax", secure: secureCookie(), path: "/", maxAge: 0 });
}

export async function getCurrentAdmin(): Promise<SessionAdmin | null> {
  const jar = await cookies();
  const adminId = await verifySession(jar.get(SESSION_COOKIE)?.value);
  if (!adminId) return null;
  return prisma.admin.findUnique({ where: { id: adminId }, select: { id: true, name: true, email: true } });
}

export async function requireAdmin(): Promise<SessionAdmin> {
  const admin = await getCurrentAdmin();
  if (!admin) throw new ApiError(401, "Please sign in to continue");
  return admin;
}
