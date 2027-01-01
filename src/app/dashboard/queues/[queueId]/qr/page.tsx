import { notFound, redirect } from "next/navigation";
import { getCurrentAdmin } from "@/lib/auth";
import { getOwnedQueue } from "@/lib/tenancy";
import { ApiError } from "@/lib/http";
import { QrPosterClient } from "@/components/qr/QrPosterClient";

export const metadata = { title: "Printable QR Poster" };
export const dynamic = "force-dynamic";

export default async function QueueQrPosterPage({ params }: { params: Promise<{ queueId: string }> }) {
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

  return (
    <QrPosterClient
      workspaceName={queue.workspace.name}
      queueName={queue.name}
      prefix={queue.prefix}
      joinPath={`/q/${queue.workspace.slug}/${queue.slug}`}
      configuredOrigin={process.env.APP_URL?.trim() || null}
    />
  );
}
