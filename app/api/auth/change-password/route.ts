import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { hashPassword, verifyPassword } from "@/lib/password";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  let body: unknown;
  try {
    body = await request.json();
  } catch (error) {
    if (error instanceof SyntaxError) return NextResponse.json({ error: "Invalid request." }, { status: 400 });
    throw error;
  }
  if (!isRecord(body) || typeof body.currentPassword !== "string" ||
      typeof body.newPassword !== "string" || body.newPassword.length < 8 || body.newPassword.length > 128) {
    return NextResponse.json({ error: "Enter your current password and a new password of at least 8 characters." }, { status: 400 });
  }

  const db = getDb();
  const user = await db.user.findUnique({ where: { id: session.sub }, select: { passwordHash: true } });
  if (!user || !(await verifyPassword(body.currentPassword, user.passwordHash))) {
    return NextResponse.json({ error: "Current password is incorrect." }, { status: 401 });
  }

  await db.user.update({
    where: { id: session.sub },
    data: { passwordHash: await hashPassword(body.newPassword) },
  });
  return NextResponse.json({ message: "Password updated." });
}
