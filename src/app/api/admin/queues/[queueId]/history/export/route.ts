import { route } from "@/lib/http";
import { requireAdmin } from "@/lib/auth";
import { getOwnedQueue } from "@/lib/tenancy";
import { getHistory, parseHistoryFilter } from "@/lib/history";
import { toCsv } from "@/lib/csv";
import { formatTimeInZone, getAppTimeZone } from "@/lib/time";
import { slugify } from "@/lib/slug";

type Ctx = { params: Promise<{ queueId: string }> };

export const GET = route<Ctx>(async (req, ctx) => {
  const admin = await requireAdmin();
  const { queueId } = await ctx.params;
  const queue = await getOwnedQueue(admin.id, queueId);
  const filter = parseHistoryFilter(new URL(req.url));
  const { tokens } = await getHistory(queueId, filter);
  const tz = getAppTimeZone();

  const csv = toCsv(
    [
      "Date",
      "Token",
      "Number",
      "Customer Name",
      "Phone",
      "Priority",
      "Status",
      "Counter",
      "Issued At",
      "Called At",
      "Completed At",
      "Wait (sec)",
      "Service (sec)",
      "Wait (min)",
      "Service (min)",
    ],
    tokens.map((t) => [
      t.serviceDate,
      t.code,
      t.number,
      t.customerName ?? "",
      t.customerPhone ?? "",
      t.isPriority ? "Yes" : "No",
      t.status,
      t.counter?.name ?? "",
      formatTimeInZone(t.issuedAt, tz),
      formatTimeInZone(t.calledAt, tz),
      formatTimeInZone(t.completedAt, tz),
      t.waitSeconds ?? "",
      t.serviceSeconds ?? "",
      t.waitSeconds != null ? (t.waitSeconds / 60).toFixed(1) : "",
      t.serviceSeconds != null ? (t.serviceSeconds / 60).toFixed(1) : "",
    ]),
  );

  const statusPart = filter.status === "ALL" ? "all" : filter.status.toLowerCase();
  const filename = `waitroom-${slugify(queue.workspace.name)}-${queue.slug}-${filter.date}-${statusPart}.csv`;

  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
});
