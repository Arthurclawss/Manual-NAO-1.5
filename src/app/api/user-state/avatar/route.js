import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/session";
import { saveUserAvatar } from "@/lib/user-state-store";

export async function PUT(request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Corpo da requisição inválido." }, { status: 400 });
  }

  const result = await saveUserAvatar(user.id, body?.avatar);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json({ ok: true, avatarRaw: result.avatarRaw });
}
