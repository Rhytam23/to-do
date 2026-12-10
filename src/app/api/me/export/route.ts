import { NextResponse } from "next/server";
import { route } from "@/lib/api";
import { requireUser } from "@/lib/session";
import { exportUserData } from "@/services/account.service";

/** Exports the signed-in user's own data as JSON (scoped by userId). */
export const GET = route(async () => {
  const current = await requireUser();
  const data = await exportUserData(current.id);
  return NextResponse.json(data, {
    status: 200,
    headers: { "Content-Disposition": 'attachment; filename="to-do-export.json"' },
  });
});
