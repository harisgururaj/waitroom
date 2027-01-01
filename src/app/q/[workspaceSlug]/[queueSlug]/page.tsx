import { notFound } from "next/navigation";
import { getPublicQueueSnapshot } from "@/lib/snapshots";
import { JoinQueueClient } from "@/components/public/JoinQueueClient";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ workspaceSlug: string; queueSlug: string }>;
}) {
  const { workspaceSlug, queueSlug } = await params;
  const snap = await getPublicQueueSnapshot(workspaceSlug, queueSlug);
  if (!snap) return { title: "Queue Not Found" };
  return { title: `${snap.queue.name} · ${snap.workspace.name}` };
}

export default async function PublicJoinQueuePage({
  params,
}: {
  params: Promise<{ workspaceSlug: string; queueSlug: string }>;
}) {
  const { workspaceSlug, queueSlug } = await params;
  const snap = await getPublicQueueSnapshot(workspaceSlug, queueSlug);
  if (!snap) notFound();

  return <JoinQueueClient initialSnapshot={snap} />;
}
