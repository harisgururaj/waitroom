import { jwtVerify, SignJWT } from "jose";

export const SESSION_COOKIE = "wr_session";
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7;

let warned = false;

function getSecret(): Uint8Array {
  let secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 16) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("AUTH_SECRET must be set (min 16 chars) in production.");
    }
    if (!warned) {
      warned = true;
      console.warn("[waitroom] AUTH_SECRET missing or too short — using an insecure development secret.");
    }
    secret = "waitroom-insecure-development-secret";
  }
  return new TextEncoder().encode(secret);
}

export async function signSession(adminId: string): Promise<string> {
  return new SignJWT({ typ: "admin" })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(adminId)
    .setIssuedAt()
    .setIssuer("waitroom")
    .setExpirationTime(`${SESSION_MAX_AGE_SECONDS}s`)
    .sign(getSecret());
}

export async function verifySession(token: string | undefined | null): Promise<string | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, getSecret(), { issuer: "waitroom", algorithms: ["HS256"] });
    return typeof payload.sub === "string" ? payload.sub : null;
  } catch {
    return null;
  }
}
