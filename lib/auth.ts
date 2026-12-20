import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { getDb } from "@/lib/db";

const SESSION_COOKIE = "hamrocheckout_session";
const SESSION_DURATION_SECONDS = 60 * 60 * 24 * 7;

type SessionClaims = {
  sub: string;
  iat: number;
  exp: number;
};

function isSessionClaims(value: unknown): value is SessionClaims {
  if (!value || typeof value !== "object") return false;
  const claims = value as Record<string, unknown>;
  const now = Math.floor(Date.now() / 1000);
  return (
    typeof claims.sub === "string" &&
    claims.sub.length > 0 &&
    typeof claims.iat === "number" &&
    claims.iat <= now &&
    typeof claims.exp === "number" &&
    claims.exp > now &&
    claims.exp > claims.iat
  );
}

export class AuthError extends Error {
  constructor(
    message: string,
    readonly status: 401 | 403,
  ) {
    super(message);
    this.name = "AuthError";
  }
}

function getSessionSecret() {
  const secret = process.env.SESSION_SECRET;
  if (!secret || Buffer.byteLength(secret) < 32) {
    throw new Error("SESSION_SECRET must contain at least 32 characters.");
  }
  return secret;
}

export function assertSessionConfigured() {
  getSessionSecret();
}

function sign(payload: string) {
  return createHmac("sha256", getSessionSecret()).update(payload).digest("base64url");
}

function parseClaims(payload: string): SessionClaims | null {
  let claims: unknown;
  try {
    claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  } catch (error) {
    if (error instanceof SyntaxError) return null;
    throw error;
  }
  return isSessionClaims(claims) ? claims : null;
}

export async function getSession() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const [payload, signature, extra] = token.split(".");
  if (!payload || !signature || extra !== undefined) return null;
  const expected = Buffer.from(sign(payload));
  const provided = Buffer.from(signature);
  if (expected.length !== provided.length || !timingSafeEqual(expected, provided)) return null;

  return parseClaims(payload);
}

export async function createSession(userId: string) {
  if (!userId) throw new Error("A user ID is required to create a session.");
  const now = Math.floor(Date.now() / 1000);
  const payload = Buffer.from(JSON.stringify({
    sub: userId,
    iat: now,
    exp: now + SESSION_DURATION_SECONDS,
  })).toString("base64url");
  const token = `${payload}.${sign(payload)}`;

  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DURATION_SECONDS,
  });
}

export async function clearSession() {
  (await cookies()).delete(SESSION_COOKIE);
}

export async function requireStoreMembership(storeId: string) {
  const session = await getSession();
  if (!session) throw new AuthError("Authentication required.", 401);

  const membership = await getDb().storeMember.findUnique({
    where: {
      storeId_userId: {
        storeId,
        userId: session.sub,
      },
    },
    select: { role: true, store: { select: { isActive: true } } },
  });
  if (!membership || !membership.store.isActive) {
    throw new AuthError("You do not have access to this store.", 403);
  }
  return { userId: session.sub, role: membership.role };
}

export async function requireStoreSlugAccess(storeSlug: string) {
  const session = await getSession();
  if (!session) throw new AuthError("Authentication required.", 401);

  const store = await getDb().store.findUnique({
    where: { slug: storeSlug },
    select: { id: true, isActive: true },
  });
  if (!store || !store.isActive) {
    throw new AuthError("You do not have access to this store.", 403);
  }

  const membership = await getDb().storeMember.findUnique({
    where: {
      storeId_userId: {
        storeId: store.id,
        userId: session.sub,
      },
    },
    select: { role: true },
  });
  if (!membership) throw new AuthError("You do not have access to this store.", 403);
  return { userId: session.sub, storeId: store.id, role: membership.role };
}

export async function requireAdmin() {
  const session = await getSession();
  if (!session) throw new AuthError("Authentication required.", 401);

  const user = await getDb().user.findUnique({
    where: { id: session.sub },
    select: { platformRole: true },
  });
  if (user?.platformRole !== "ADMIN") {
    throw new AuthError("Administrator access is required.", 403);
  }
  return { userId: session.sub };
}
