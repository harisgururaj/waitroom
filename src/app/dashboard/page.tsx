import { redirect } from "next/navigation";
import { getCurrentAdmin } from "@/lib/auth";
import { getAdminWorkspaces } from "@/lib/admin-data";
import { prisma } from "@/lib/prisma";
import { summarizeTokens } from "@/lib/stats";
import { getAppTimeZone, todayServiceDate } from "@/lib/time";
import { DashboardClient } from "@/components/dashboard/DashboardClient";

export const metadata = { title: "Dashboard" };
export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/login");

  const serviceDate = todayServiceDate();
  const [workspaces, todayRows] = await Promise.all([
    getAdminWorkspaces(admin.id),
    prisma.token.findMany({
      where: { serviceDate, queue: { workspace: { adminId: admin.id } } },
      select: { status: true, waitSeconds: true, serviceSeconds: true, issuedAt: true },
    }),
  ]);

  const initialOverview = {
    serviceDate,
    summary: summarizeTokens(todayRows, getAppTimeZone()),
  };

  return <DashboardClient initialWorkspaces={workspaces} initialOverview={initialOverview} />;
}
