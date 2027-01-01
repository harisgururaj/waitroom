import type { Prisma, TokenStatus } from "@prisma/client";
import { prisma } from "./prisma";
import { ApiError } from "./http";
import { historyFilterSchema } from "./validators";
import { isValidServiceDate, todayServiceDate, getAppTimeZone } from "./time";
import { summarizeTokens } from "./stats";

export type HistoryFilter = { date: string; status: "ALL" | TokenStatus; q: string };

export function parseHistoryFilter(url: URL): HistoryFilter {
  const parsed = historyFilterSchema.safeParse({
    date: url.searchParams.get("date") ?? undefined,
    status: (url.searchParams.get("status") ?? "ALL").toUpperCase(),
    q: url.searchParams.get("q") ?? "",
  });
  if (!parsed.success) throw new ApiError(400, parsed.error.issues[0]?.message ?? "Invalid filters");
  const date = parsed.data.date || todayServiceDate();
  if (!isValidServiceDate(date)) throw new ApiError(400, "Date must be in YYYY-MM-DD format");
  return { date, status: parsed.data.status, q: parsed.data.q };
}

export function historyWhere(queueId: string, filter: HistoryFilter): Prisma.TokenWhereInput {
  const q = filter.q.trim();
  return {
    queueId,
    serviceDate: filter.date,
    ...(filter.status !== "ALL" ? { status: filter.status } : {}),
    ...(q
      ? {
          OR: [
            { code: { contains: q.toUpperCase() } },
            { customerName: { contains: q } },
            { customerPhone: { contains: q } },
          ],
        }
      : {}),
  };
}

export async function getHistory(queueId: string, filter: HistoryFilter) {
  const [tokens, dayRows] = await Promise.all([
    prisma.token.findMany({
      where: historyWhere(queueId, filter),
      orderBy: { number: "asc" },
      include: { counter: { select: { name: true } } },
    }),
    prisma.token.findMany({
      where: { queueId, serviceDate: filter.date },
      select: { status: true, waitSeconds: true, serviceSeconds: true, issuedAt: true },
    }),
  ]);
  return { tokens, summary: summarizeTokens(dayRows, getAppTimeZone()) };
}
