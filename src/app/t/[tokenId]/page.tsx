import { notFound } from "next/navigation";
import { getPublicTokenSnapshot } from "@/lib/snapshots";
import { TokenTrackerClient } from "@/components/public/TokenTrackerClient";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ tokenId: string }> }) {
  const { tokenId } = await params;
  const snap = await getPublicTokenSnapshot(tokenId);
  if (!snap) return { title: "Token Not Found" };
  return { title: `Token ${snap.token.code} · ${snap.queue.workspaceName}` };
}

export default async function PublicTokenPage({ params }: { params: Promise<{ tokenId: string }> }) {
  const { tokenId } = await params;
  const snap = await getPublicTokenSnapshot(tokenId);
  if (!snap) notFound();

  return <TokenTrackerClient initialSnapshot={snap} />;
}
