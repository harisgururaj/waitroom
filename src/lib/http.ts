import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import type { z } from "zod";

export class ApiError extends Error {
  status: number;
  details?: unknown;
  constructor(status: number, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

export function jsonNoStore(data: unknown, init?: ResponseInit) {
  const res = NextResponse.json(data, init);
  res.headers.set("Cache-Control", "no-store, max-age=0");
  return res;
}

export async function parseJson<S extends z.ZodType>(req: Request, schema: S): Promise<z.infer<S>> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    throw new ApiError(400, "Request body must be valid JSON");
  }
  const result = schema.safeParse(body);
  if (!result.success) {
    const issue = result.error.issues[0];
    const path = issue?.path?.length ? `${issue.path.join(".")}: ` : "";
    throw new ApiError(400, issue ? `${path}${issue.message}` : "Invalid request body");
  }
  return result.data;
}

/** Rejects cross-site state-changing requests (defence in depth on top of SameSite cookies). */
function assertSameOrigin(req: Request) {
  if (req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS") return;
  const origin = req.headers.get("origin");
  if (!origin) return;
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    throw new ApiError(403, "Invalid request origin");
  }
  if (host && originHost !== host) throw new ApiError(403, "Cross-origin request blocked");
}

export function errorResponse(error: unknown) {
  if (error instanceof ApiError) {
    return jsonNoStore(
      { error: error.message, ...(error.details !== undefined ? { details: error.details } : {}) },
      { status: error.status },
    );
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2025") return jsonNoStore({ error: "Record not found" }, { status: 404 });
    if (error.code === "P2002") return jsonNoStore({ error: "That value is already taken" }, { status: 409 });
  }
  console.error("[waitroom] Unhandled API error", error);
  return jsonNoStore({ error: "Something went wrong. Please try again." }, { status: 500 });
}

type Ctx = { params: Promise<Record<string, string>> };

/** Wraps a route handler with origin checks and uniform JSON error handling. */
export function route<C = Ctx>(handler: (req: Request, ctx: C) => Promise<Response>) {
  return async (req: Request, ctx: C): Promise<Response> => {
    try {
      assertSameOrigin(req);
      return await handler(req, ctx);
    } catch (error) {
      return errorResponse(error);
    }
  };
}

export function clientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0]!.trim();
  return req.headers.get("x-real-ip") ?? "local";
}
