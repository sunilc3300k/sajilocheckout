import { NextResponse } from "next/server";
import { assertSessionConfigured, createSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { verifyPassword } from "@/lib/password";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json({ error: "Invalid request." }, { status: 400 });
    }
    throw error;
  }
  if (!isRecord(body)) {
    return NextResponse.json({ error: "Enter your email and password." }, { status: 400 });
  }

  const input = body;
  const email = typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
  const password = typeof input.password === "string" ? input.password : "";
  if (!EMAIL_PATTERN.test(email) || email.length > 254 || !password || password.length > 128) {
    return NextResponse.json({ error: "Enter your email and password." }, { status: 400 });
  }

  try {
    assertSessionConfigured();
  } catch {
    return NextResponse.json({ error: "Seller sign-in is not configured." }, { status: 503 });
  }

  const user = await getDb().user.findUnique({
    where: { email },
    select: { id: true, passwordHash: true, platformRole: true },
  });
  if (!user || !(await verifyPassword(password, user.passwordHash))) {
    return NextResponse.json({ error: "Email or password is incorrect." }, { status: 401 });
  }

  await createSession(user.id);
  return NextResponse.json({ role: user.platformRole });
}
