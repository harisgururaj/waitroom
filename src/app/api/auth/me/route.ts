import { jsonNoStore, route } from "@/lib/http";
import { requireAdmin } from "@/lib/auth";

export const GET = route(async () => {
  const admin = await requireAdmin();
  return jsonNoStore({ admin });
});
