import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { assertSessionConfigured, createSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { hashPassword } from "@/lib/password";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_PATTERN = /^[0-9]{10}$/;
const SLUG_PATTERN = /^[a-z0-9](?:[a-z0-9-]{1,48}[a-z0-9])$/;
const RESERVED_SLUGS = new Set(["admin", "api", "auth", "dashboard", "register", "sign-in"]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isValidFee(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 && value <= 100000;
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
    return NextResponse.json({ error: "Complete all required fields." }, { status: 400 });
  }

  const input = body;
  const fullName = typeof input.fullName === "string" ? input.fullName.trim() : "";
  const email = typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
  const phone = typeof input.phone === "string" ? input.phone.trim() : "";
  const password = typeof input.password === "string" ? input.password : "";
  const storeName = typeof input.storeName === "string" ? input.storeName.trim() : "";
  const storeSlug = typeof input.storeSlug === "string" ? input.storeSlug.trim().toLowerCase() : "";
  const valleyFeeNpr = input.valleyFeeNpr;
  const outsideValleyDefaultNpr = input.outsideValleyDefaultNpr;

  if (
    !fullName || fullName.length > 100 ||
    !EMAIL_PATTERN.test(email) || email.length > 254 ||
    !PHONE_PATTERN.test(phone) ||
    password.length < 8 || password.length > 128 ||
    !storeName || storeName.length > 100 ||
    !SLUG_PATTERN.test(storeSlug) || RESERVED_SLUGS.has(storeSlug) ||
    !isValidFee(valleyFeeNpr) || !isValidFee(outsideValleyDefaultNpr)
  ) {
    return NextResponse.json({
      error: "Check your details. Enter a 10-digit phone number, use a password of at least 8 characters, and use a valid store link.",
    }, { status: 400 });
  }

  try {
    assertSessionConfigured();
  } catch {
    return NextResponse.json({ error: "Set a SESSION_SECRET with at least 32 characters before registering." }, { status: 503 });
  }

  const passwordHash = await hashPassword(password);
  try {
    const account = await getDb().$transaction(async (transaction) => {
      const user = await transaction.user.create({
        data: { fullName, email, phone, passwordHash },
        select: { id: true },
      });
      const store = await transaction.store.create({
        data: {
          name: storeName,
          slug: storeSlug,
          valleyFeeNpr,
          outsideValleyDefaultNpr,
          memberships: {
            create: {
              role: "OWNER",
              user: { connect: { id: user.id } },
            },
          },
        },
        select: { id: true, name: true, slug: true },
      });
      return { userId: user.id, store };
    });
    await createSession(account.userId);
    return NextResponse.json({ store: account.store }, { status: 201 });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json({ error: "That email, phone number, or store link is already registered." }, { status: 409 });
    }
    throw error;
  }
}
