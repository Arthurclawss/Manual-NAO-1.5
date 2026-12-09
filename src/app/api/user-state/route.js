import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/session";
import { getUserState } from "@/lib/user-state-store";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  const state = await getUserState(user.id);
  return NextResponse.json(state);
}
