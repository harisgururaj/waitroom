import { randomUUID } from "crypto";
import { Prisma, type Counter, type Token, type TokenStatus } from "@prisma/client";
import { prisma } from "./prisma";
import { ApiError } from "./http";
import { secondsBetween, todayServiceDate } from "./time";

/**
 * The queue engine: every state transition of a token happens here, inside a
 * transaction, with optimistic "compare-and-set" guards so two desks pressing
 * "Call Next" at the same instant can never claim the same token.
 */

type Tx = Prisma.TransactionClient;
type CounterWithActive = Counter & { activeToken: Token | null };

export const WAITING_ORDER: Prisma.TokenOrderByWithRelationInput[] = [{ isPriority: "desc" }, { sortKey: "asc" }];
export const ACTIVE_STATUSES: TokenStatus[] = ["CALLED", "SERVING"];
export const PARKED_STATUSES: TokenStatus[] = ["HOLD", "SKIPPED"];
export const FINAL_STATUSES: TokenStatus[] = ["SERVED", "CANCELED"];

const RETRYABLE_CODES = new Set(["P2002", "P2034", "P1008"]);

function isRetryable(error: unknown): boolean {
  if (error instanceof Prisma.PrismaClientKnownRequestError) return RETRYABLE_CODES.has(error.code);
  if (error instanceof Error) return /database is locked|SQLITE_BUSY/i.test(error.message);
  return false;
}

async function runTx<T>(fn: (tx: Tx) => Promise<T>, attempts = 6): Promise<T> {
  let lastError: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      return await prisma.$transaction(fn, { maxWait: 5000, timeout: 10000 });
    } catch (error) {
      if (error instanceof ApiError || !isRetryable(error)) throw error;
      lastError = error;
      await new Promise((r) => setTimeout(r, 25 * (i + 1) + Math.random() * 40));
    }
  }
  console.error("[waitroom] transaction retries exhausted", lastError);
  throw new ApiError(503, "The queue is busy right now — please try again.");
}

export function formatTokenCode(prefix: string, number: number) {
  return `${prefix}-${String(number).padStart(3, "0")}`;
}

/** Accepts "A-12", "a12", "A-012" and returns the canonical "A-012". */
export function normalizeTokenCode(raw: string): string | null {
  const match = raw.trim().toUpperCase().replace(/\s+/g, "").match(/^([A-Z][A-Z0-9]{0,2}?)-?(\d{1,6})$/);
  if (!match) return null;
  return formatTokenCode(match[1]!, Number(match[2]));
}

// ---------------------------------------------------------------------------
// Issuing
// ---------------------------------------------------------------------------

export async function issueToken(input: {
  queueId: string;
  customerName?: string | null;
  customerPhone?: string | null;
  isPriority?: boolean;
}) {
  return runTx(async (tx) => {
    const queue = await tx.queue.findUnique({ where: { id: input.queueId }, select: { prefix: true } });
    if (!queue) throw new ApiError(404, "Queue not found");
    const serviceDate = todayServiceDate();
    // Daily reset: numbering is scoped to (queue, serviceDate). The unique index on
    // [queueId, serviceDate, number] makes a concurrent duplicate fail & retry.
    const last = await tx.token.findFirst({
      where: { queueId: input.queueId, serviceDate },
      orderBy: { number: "desc" },
      select: { number: true },
    });
    const number = (last?.number ?? 0) + 1;
    return tx.token.create({
      data: {
        queueId: input.queueId,
        number,
        code: formatTokenCode(queue.prefix, number),
        qrSecret: randomUUID(),
        customerName: input.customerName ?? null,
        customerPhone: input.customerPhone ?? null,
        isPriority: Boolean(input.isPriority),
        serviceDate,
        sortKey: Date.now(),
      },
    });
  });
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

async function loadCounter(tx: Tx, queueId: string, counterId: string): Promise<CounterWithActive> {
  const counter = await tx.counter.findFirst({ where: { id: counterId, queueId }, include: { activeToken: true } });
  if (!counter) throw new ApiError(404, "Counter not found in this queue");
  return counter;
}

function assertOpen(counter: Counter) {
  if (counter.status !== "OPEN") {
    throw new ApiError(
      409,
      `${counter.name} is ${counter.status === "BREAK" ? "on break" : "closed"}. Set it to OPEN to serve tokens.`,
    );
  }
}

function requireActive(counter: CounterWithActive): Token {
  const token = counter.activeToken;
  if (!token || !ACTIVE_STATUSES.includes(token.status)) {
    throw new ApiError(409, `No token is currently called at ${counter.name}.`);
  }
  return token;
}

async function completeToken(tx: Tx, token: Token, now: Date) {
  const start = token.servedAt ?? token.calledAt ?? now;
  return tx.token.update({
    where: { id: token.id },
    data: { status: "SERVED", servedAt: start, completedAt: now, serviceSeconds: secondsBetween(start, now) },
  });
}

/** Completes whatever is active at the counter (pressing "Next" implies the current visitor is done). */
async function releaseCurrent(tx: Tx, counter: CounterWithActive, now: Date): Promise<string | null> {
  const token = counter.activeToken;
  if (!token) return null;
  let completed: string | null = null;
  if (ACTIVE_STATUSES.includes(token.status)) {
    await completeToken(tx, token, now);
    completed = token.code;
  }
  await tx.counter.update({ where: { id: counter.id }, data: { activeTokenId: null } });
  return completed;
}

async function loadQueueToken(tx: Tx, queueId: string, tokenId: string) {
  const token = await tx.token.findFirst({ where: { id: tokenId, queueId } });
  if (!token) throw new ApiError(404, "Token not found in this queue");
  return token;
}

// ---------------------------------------------------------------------------
// Desk actions
// ---------------------------------------------------------------------------

export type ActionResult = { message: string; tokenId?: string | null; code?: string | null };

export async function callNext(queueId: string, counterId: string): Promise<ActionResult> {
  return runTx(async (tx) => {
    const now = new Date();
    const counter = await loadCounter(tx, queueId, counterId);
    assertOpen(counter);
    const completed = await releaseCurrent(tx, counter, now);
    const serviceDate = todayServiceDate();

    for (let i = 0; i < 5; i++) {
      const next = await tx.token.findFirst({
        where: { queueId, serviceDate, status: "WAITING" },
        orderBy: WAITING_ORDER,
      });
      if (!next) {
        return {
          message: completed ? `${completed} completed. No one else is waiting.` : "No one is waiting right now.",
          tokenId: null,
          code: null,
        };
      }
      const claimed = await tx.token.updateMany({
        where: { id: next.id, status: "WAITING" },
        data: {
          status: "CALLED",
          counterId,
          calledAt: now,
          announcedAt: now,
          waitSeconds: secondsBetween(next.issuedAt, now),
        },
      });
      if (claimed.count === 1) {
        await tx.counter.update({ where: { id: counterId }, data: { activeTokenId: next.id } });
        return {
          message: `${completed ? `${completed} completed · ` : ""}Now calling ${next.code}`,
          tokenId: next.id,
          code: next.code,
        };
      }
    }
    throw new ApiError(409, "Another desk just called that token — please try again.");
  });
}

export async function recallToken(queueId: string, counterId: string): Promise<ActionResult> {
  return runTx(async (tx) => {
    const counter = await loadCounter(tx, queueId, counterId);
    const token = requireActive(counter);
    await tx.token.update({
      where: { id: token.id },
      data: { recallCount: { increment: 1 }, announcedAt: new Date() },
    });
    return { message: `Recalled ${token.code}`, tokenId: token.id, code: token.code };
  });
}

export async function startServing(queueId: string, counterId: string): Promise<ActionResult> {
  return runTx(async (tx) => {
    const counter = await loadCounter(tx, queueId, counterId);
    const token = requireActive(counter);
    if (token.status === "SERVING") return { message: `${token.code} is already being served`, tokenId: token.id };
    await tx.token.update({ where: { id: token.id }, data: { status: "SERVING", servedAt: new Date() } });
    return { message: `${token.code} checked in`, tokenId: token.id, code: token.code };
  });
}

export async function markServed(queueId: string, counterId: string): Promise<ActionResult> {
  return runTx(async (tx) => {
    const now = new Date();
    const counter = await loadCounter(tx, queueId, counterId);
    const token = requireActive(counter);
    await completeToken(tx, token, now);
    await tx.counter.update({ where: { id: counter.id }, data: { activeTokenId: null } });
    return { message: `${token.code} marked as served`, tokenId: token.id, code: token.code };
  });
}

export async function parkToken(queueId: string, counterId: string, status: "HOLD" | "SKIPPED"): Promise<ActionResult> {
  return runTx(async (tx) => {
    const counter = await loadCounter(tx, queueId, counterId);
    const token = requireActive(counter);
    await tx.token.update({ where: { id: token.id }, data: { status } });
    await tx.counter.update({ where: { id: counter.id }, data: { activeTokenId: null } });
    return {
      message: status === "HOLD" ? `${token.code} put on hold` : `${token.code} skipped`,
      tokenId: token.id,
      code: token.code,
    };
  });
}

/** Brings a specific waiting / held / skipped / served token to this counter as CALLED. */
export async function resumeToken(queueId: string, counterId: string, tokenId: string): Promise<ActionResult> {
  return runTx(async (tx) => {
    const now = new Date();
    const counter = await loadCounter(tx, queueId, counterId);
    assertOpen(counter);
    const token = await loadQueueToken(tx, queueId, tokenId);
    if (!["WAITING", "HOLD", "SKIPPED", "SERVED"].includes(token.status)) {
      throw new ApiError(409, `${token.code} is ${token.status.toLowerCase()} and can't be called.`);
    }
    if (token.serviceDate !== todayServiceDate()) throw new ApiError(409, `${token.code} was issued on ${token.serviceDate}.`);
    const wasRecovered = token.status !== "WAITING";
    const completed = counter.activeToken?.id === token.id ? null : await releaseCurrent(tx, counter, now);
    const claimed = await tx.token.updateMany({
      where: { id: token.id, status: token.status },
      data: {
        status: "CALLED",
        counterId,
        calledAt: now,
        servedAt: null,
        completedAt: null,
        serviceSeconds: null,
        waitSeconds: token.waitSeconds ?? secondsBetween(token.issuedAt, now),
        announcedAt: now,
        recallCount: token.calledAt ? { increment: 1 } : undefined,
      },
    });
    if (claimed.count !== 1) throw new ApiError(409, `${token.code} was just updated by another desk.`);
    await tx.counter.update({ where: { id: counterId }, data: { activeTokenId: token.id } });
    return {
      message: `${completed ? `${completed} completed · ` : ""}${
        wasRecovered ? `Token ${token.code} returned to ${counter.name}` : `Now calling ${token.code}`
      }`,
      tokenId: token.id,
      code: token.code,
    };
  });
}

/** Sends a held / skipped / served token back to the front of its waiting line. */
export async function requeueToken(queueId: string, tokenId: string): Promise<ActionResult> {
  return runTx(async (tx) => {
    const token = await loadQueueToken(tx, queueId, tokenId);
    if (![...PARKED_STATUSES, "SERVED"].includes(token.status)) {
      throw new ApiError(409, `Only held, skipped, or served tokens can be returned to waiting.`);
    }
    if (token.serviceDate !== todayServiceDate()) throw new ApiError(409, `${token.code} was issued on ${token.serviceDate}.`);
    await tx.counter.updateMany({ where: { activeTokenId: token.id }, data: { activeTokenId: null } });
    const head = await tx.token.findFirst({
      where: { queueId, serviceDate: token.serviceDate, status: "WAITING", isPriority: token.isPriority },
      orderBy: { sortKey: "asc" },
      select: { sortKey: true },
    });
    await tx.token.update({
      where: { id: token.id },
      data: {
        status: "WAITING",
        counterId: null,
        sortKey: head ? head.sortKey - 1 : Date.now(),
        calledAt: null,
        servedAt: null,
        completedAt: null,
        waitSeconds: null,
        serviceSeconds: null,
      },
    });
    return { message: `Token ${token.code} returned to waiting queue`, tokenId: token.id, code: token.code };
  });
}

/** Moves a specific token (including accidentally served or skipped) into HOLD. */
export async function holdTokenById(queueId: string, tokenId: string): Promise<ActionResult> {
  return runTx(async (tx) => {
    const token = await loadQueueToken(tx, queueId, tokenId);
    if (token.status === "CANCELED") throw new ApiError(409, `${token.code} is canceled.`);
    if (token.serviceDate !== todayServiceDate()) throw new ApiError(409, `${token.code} was issued on ${token.serviceDate}.`);
    await tx.counter.updateMany({ where: { activeTokenId: token.id }, data: { activeTokenId: null } });
    await tx.token.update({
      where: { id: token.id },
      data: {
        status: "HOLD",
        servedAt: null,
        completedAt: null,
        serviceSeconds: null,
      },
    });
    return { message: `Token ${token.code} moved to hold`, tokenId: token.id, code: token.code };
  });
}

export async function cancelTokenByStaff(queueId: string, tokenId: string): Promise<ActionResult> {
  return runTx(async (tx) => {
    const token = await loadQueueToken(tx, queueId, tokenId);
    if (FINAL_STATUSES.includes(token.status)) throw new ApiError(409, `${token.code} is already ${token.status.toLowerCase()}.`);
    await tx.counter.updateMany({ where: { activeTokenId: token.id }, data: { activeTokenId: null } });
    await tx.token.update({ where: { id: token.id }, data: { status: "CANCELED", completedAt: new Date() } });
    return { message: `${token.code} canceled`, tokenId: token.id, code: token.code };
  });
}

/** Scan-to-serve: moves any open token straight to SERVING at this counter. */
export async function checkInToken(queueId: string, counterId: string, tokenId: string): Promise<ActionResult> {
  return runTx(async (tx) => {
    const now = new Date();
    const counter = await loadCounter(tx, queueId, counterId);
    assertOpen(counter);
    const token = await loadQueueToken(tx, queueId, tokenId);
    if (FINAL_STATUSES.includes(token.status)) throw new ApiError(409, `${token.code} is already ${token.status.toLowerCase()}.`);
    if (token.serviceDate !== todayServiceDate()) throw new ApiError(409, `${token.code} expired (issued ${token.serviceDate}).`);
    if (token.status === "SERVING" && counter.activeTokenId === token.id) {
      return { message: `${token.code} is already being served here`, tokenId: token.id, code: token.code };
    }
    // Release it from any other desk that had it called.
    await tx.counter.updateMany({
      where: { activeTokenId: token.id, NOT: { id: counter.id } },
      data: { activeTokenId: null },
    });
    const completed = counter.activeTokenId === token.id ? null : await releaseCurrent(tx, counter, now);
    await tx.token.update({
      where: { id: token.id },
      data: {
        status: "SERVING",
        counterId,
        calledAt: token.calledAt ?? now,
        waitSeconds: token.waitSeconds ?? secondsBetween(token.issuedAt, now),
        servedAt: now,
        announcedAt: token.announcedAt ?? now,
      },
    });
    await tx.counter.update({ where: { id: counterId }, data: { activeTokenId: token.id } });
    return {
      message: `${completed ? `${completed} completed · ` : ""}${token.code} checked in and now serving`,
      tokenId: token.id,
      code: token.code,
    };
  });
}

// ---------------------------------------------------------------------------
// Customer self-service
// ---------------------------------------------------------------------------

export async function cancelTokenByCustomer(tokenId: string): Promise<ActionResult> {
  return runTx(async (tx) => {
    const token = await tx.token.findUnique({ where: { id: tokenId } });
    if (!token) throw new ApiError(404, "Token not found");
    if (token.status === "SERVING") throw new ApiError(409, "You're already being served — please speak to the staff.");
    if (FINAL_STATUSES.includes(token.status)) throw new ApiError(409, `This token is already ${token.status.toLowerCase()}.`);
    await tx.counter.updateMany({ where: { activeTokenId: token.id }, data: { activeTokenId: null } });
    await tx.token.update({ where: { id: token.id }, data: { status: "CANCELED", completedAt: new Date() } });
    return { message: "You have left the queue.", tokenId: token.id, code: token.code };
  });
}

/**
 * Moves a waiting token behind the next `spots` people. Stepping behind regular
 * visitors drops the priority flag (the visitor chose to wait longer).
 */
export async function stepBackToken(tokenId: string, spots = 2): Promise<ActionResult & { moved: number }> {
  return runTx(async (tx) => {
    const token = await tx.token.findUnique({ where: { id: tokenId } });
    if (!token) throw new ApiError(404, "Token not found");
    if (token.status !== "WAITING") throw new ApiError(409, "Only tokens that are still waiting can step back.");
    const line = await tx.token.findMany({
      where: { queueId: token.queueId, serviceDate: token.serviceDate, status: "WAITING" },
      orderBy: WAITING_ORDER,
      select: { id: true, isPriority: true, sortKey: true },
    });
    const idx = line.findIndex((t) => t.id === token.id);
    if (idx === -1) throw new ApiError(409, "Token is no longer waiting.");
    if (idx === line.length - 1) throw new ApiError(409, "You're already at the end of the line.");
    const targetIdx = Math.min(idx + spots, line.length - 1);
    const target = line[targetIdx]!;
    const after = line[targetIdx + 1];
    const sortKey =
      after && after.isPriority === target.isPriority ? (target.sortKey + after.sortKey) / 2 : target.sortKey + 1;
    await tx.token.update({ where: { id: token.id }, data: { sortKey, isPriority: target.isPriority } });
    const moved = targetIdx - idx;
    return { message: `You moved back ${moved} spot${moved === 1 ? "" : "s"}.`, tokenId: token.id, code: token.code, moved };
  });
}

// ---------------------------------------------------------------------------
// Estimates
// ---------------------------------------------------------------------------

export async function peopleAhead(token: Pick<Token, "queueId" | "serviceDate" | "isPriority" | "sortKey">) {
  return prisma.token.count({
    where: {
      queueId: token.queueId,
      serviceDate: token.serviceDate,
      status: "WAITING",
      OR: token.isPriority
        ? [{ isPriority: true, sortKey: { lt: token.sortKey } }]
        : [{ isPriority: true }, { isPriority: false, sortKey: { lt: token.sortKey } }],
    },
  });
}

/** Observed average service time today (≥3 samples), otherwise the configured average. */
export async function effectiveServiceSeconds(queueId: string, avgServiceMins: number) {
  const agg = await prisma.token.aggregate({
    where: { queueId, serviceDate: todayServiceDate(), status: "SERVED", serviceSeconds: { gt: 0 } },
    _avg: { serviceSeconds: true },
    _count: { _all: true },
  });
  if (agg._count._all >= 3 && agg._avg.serviceSeconds) {
    // Blend with the configured value so one odd visit doesn't swing estimates wildly.
    return Math.round(agg._avg.serviceSeconds * 0.7 + avgServiceMins * 60 * 0.3);
  }
  return avgServiceMins * 60;
}

export function estimateWaitMinutes(ahead: number, serviceSeconds: number, openCounters: number) {
  if (ahead <= 0) return 0;
  return Math.max(1, Math.ceil((ahead * serviceSeconds) / Math.max(openCounters, 1) / 60));
}
