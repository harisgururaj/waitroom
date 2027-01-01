import { notFound } from "next/navigation";
import { getPublicQueueSnapshot } from "@/lib/snapshots";
import { TvDisplayClient } from "@/components/public/TvDisplayClient";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ workspaceSlug: string; queueSlug: string }>;
}) {
  const { workspaceSlug, queueSlug } = await params;
  const snap = await getPublicQueueSnapshot(workspaceSlug, queueSlug);
  if (!snap) return { title: "Display Not Found" };
  return { title: `TV · ${snap.queue.name} · ${snap.workspace.name}` };
}

export default async function PublicTvPage({
  params,
}: {
  params: Promise<{ workspaceSlug: string; queueSlug: string }>;
}) {
  const { workspaceSlug, queueSlug } = await params;
  const snap = await getPublicQueueSnapshot(workspaceSlug, queueSlug);
  if (!snap) notFound();

  return <TvDisplayClient initialSnapshot={snap} />;
}
