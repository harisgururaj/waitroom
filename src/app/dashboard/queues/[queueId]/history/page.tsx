import { notFound, redirect } from "next/navigation";
import { getCurrentAdmin } from "@/lib/auth";
import { getOwnedQueue } from "@/lib/tenancy";
import { getHistory } from "@/lib/history";
import { iso, todayServiceDate } from "@/lib/time";
import { ApiError } from "@/lib/http";
import { HistoryClient } from "@/components/history/HistoryClient";

export const metadata = { title: "Daily Token History" };
export const dynamic = "force-dynamic";

export default async function QueueHistoryPage({ params }: { params: Promise<{ queueId: string }> }) {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/login");
  const { queueId } = await params;

  let queue;
  try {
    queue = await getOwnedQueue(admin.id, queueId);
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) notFound();
    throw err;
  }

  const filter = { date: todayServiceDate(), status: "ALL" as const, q: "" };
  const { tokens, summary } = await getHistory(queueId, filter);

  return (
    <HistoryClient
      queue={{
        id: queue.id,
        name: queue.name,
        prefix: queue.prefix,
        workspaceName: queue.workspace.name,
      }}
      initialData={{
        filter,
        summary,
        tokens: tokens.map((t) => ({
          id: t.id,
          number: t.number,
          code: t.code,
          customerName: t.customerName,
          customerPhone: t.customerPhone,
          isPriority: t.isPriority,
          status: t.status,
          counterName: t.counter?.name ?? null,
          issuedAt: iso(t.issuedAt),
          calledAt: iso(t.calledAt),
          completedAt: iso(t.completedAt),
          waitSeconds: t.waitSeconds,
          serviceSeconds: t.serviceSeconds,
        })),
      }}
    />
  );
}
