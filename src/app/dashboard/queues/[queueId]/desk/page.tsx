import { notFound, redirect } from "next/navigation";
import { getCurrentAdmin } from "@/lib/auth";
import { getOwnedQueue } from "@/lib/tenancy";
import { getDeskSnapshot } from "@/lib/snapshots";
import { ApiError } from "@/lib/http";
import { DeskClient } from "@/components/desk/DeskClient";

export const metadata = { title: "Staff Counter Desk" };
export const dynamic = "force-dynamic";

export default async function QueueDeskPage({ params }: { params: Promise<{ queueId: string }> }) {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/login");
  const { queueId } = await params;

  try {
    await getOwnedQueue(admin.id, queueId);
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) notFound();
    throw err;
  }

  const initialSnapshot = await getDeskSnapshot(queueId);
  return <DeskClient initialSnapshot={initialSnapshot} />;
}
