import { NextResponse } from "next/server";
import { AuthError, requireAdmin } from "@/lib/auth";
import { getDb } from "@/lib/db";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

async function checkAdmin() {
  try {
    return { admin: await requireAdmin() };
  } catch (error) {
    if (error instanceof AuthError) {
      return { response: NextResponse.json({ error: error.message }, { status: error.status }) };
    }
    throw error;
  }
}

export async function GET() {
  const result = await checkAdmin();
  if (result.response) return result.response;

  const [stores, auditLogs] = await Promise.all([
    getDb().store.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        _count: { select: { products: true, orders: true } },
        memberships: {
          where: { role: "OWNER" },
          select: { user: { select: { fullName: true, email: true } } },
          take: 1,
        },
      },
    }),
    getDb().adminAuditLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 30,
      include: { admin: { select: { fullName: true, email: true } } },
    }),
  ]);
  return NextResponse.json({
    stores: stores.map((store) => ({
      id: store.id,
      name: store.name,
      slug: store.slug,
      isActive: store.isActive,
      smsCredits: store.smsCredits,
      monthlyOrderLimit: store.monthlyOrderLimit,
      subscriptionExpiresAt: store.subscriptionExpiresAt?.toISOString() ?? null,
      createdAt: store.createdAt.toISOString(),
      productCount: store._count.products,
      orderCount: store._count.orders,
      owner: store.memberships[0]?.user ?? null,
    })),
    auditLogs: auditLogs.map((log) => ({
      id: log.id,
      action: log.action,
      targetType: log.targetType,
      targetId: log.targetId,
      metadata: log.metadata,
      createdAt: log.createdAt.toISOString(),
      admin: log.admin.fullName,
    })),
  });
}

export async function PATCH(request: Request) {
  const result = await checkAdmin();
  if (result.response) return result.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch (error) {
    if (error instanceof SyntaxError) return NextResponse.json({ error: "Invalid request." }, { status: 400 });
    throw error;
  }
  if (!isRecord(body) || typeof body.storeId !== "string") {
    return NextResponse.json({ error: "Store ID is required." }, { status: 400 });
  }
  const hasActive = typeof body.isActive === "boolean";
  const hasCredits = body.smsCredits !== undefined &&
    typeof body.smsCredits === "number" &&
    Number.isSafeInteger(body.smsCredits) &&
    body.smsCredits >= 0 &&
    body.smsCredits <= 1000000;
  const hasPlanLimit = body.monthlyOrderLimit !== undefined &&
    typeof body.monthlyOrderLimit === "number" &&
    Number.isSafeInteger(body.monthlyOrderLimit) &&
    body.monthlyOrderLimit >= 1 &&
    body.monthlyOrderLimit <= 1000000;
  const hasExpiry = body.subscriptionExpiresAt !== undefined;
  const parsedExpiry = body.subscriptionExpiresAt === null
    ? null
    : typeof body.subscriptionExpiresAt === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.subscriptionExpiresAt)
      ? new Date(`${body.subscriptionExpiresAt}T23:59:59.999Z`)
      : undefined;
  const validExpiry = hasExpiry && (parsedExpiry === null || (parsedExpiry instanceof Date && !Number.isNaN(parsedExpiry.getTime())));
  if ((!hasActive && !hasCredits && !hasPlanLimit && !validExpiry) ||
      (body.smsCredits !== undefined && !hasCredits) ||
      (body.monthlyOrderLimit !== undefined && !hasPlanLimit) ||
      (hasExpiry && !validExpiry)) {
    return NextResponse.json({ error: "Provide a valid store status, SMS credit balance, or plan limit and expiry." }, { status: 400 });
  }

  const db = getDb();
  const store = await db.store.findUnique({ where: { id: body.storeId } });
  if (!store) return NextResponse.json({ error: "Store not found." }, { status: 404 });

  const data = {
    ...(hasActive ? { isActive: body.isActive as boolean } : {}),
    ...(hasCredits ? { smsCredits: body.smsCredits as number } : {}),
    ...(hasPlanLimit ? { monthlyOrderLimit: body.monthlyOrderLimit as number } : {}),
    ...(validExpiry ? { subscriptionExpiresAt: parsedExpiry } : {}),
  };
  const action = hasActive && body.isActive !== store.isActive
    ? body.isActive ? "store.activated" : "store.suspended"
    : hasPlanLimit || hasExpiry ? "store.plan_updated" : "store.sms_credits_updated";
  const updated = await db.$transaction(async (transaction) => {
    const saved = await transaction.store.update({ where: { id: store.id }, data });
    await transaction.adminAuditLog.create({
      data: {
        adminUserId: result.admin.userId,
        action,
        targetType: "store",
        targetId: store.id,
        metadata: {
          ...(hasActive ? { isActive: body.isActive as boolean } : {}),
          ...(hasCredits ? { smsCredits: body.smsCredits as number } : {}),
          ...(hasPlanLimit ? { monthlyOrderLimit: body.monthlyOrderLimit as number } : {}),
          ...(validExpiry ? { subscriptionExpiresAt: parsedExpiry?.toISOString() ?? null } : {}),
        },
      },
    });
    return saved;
  });
  return NextResponse.json({
    store: {
      id: updated.id,
      name: updated.name,
      slug: updated.slug,
      isActive: updated.isActive,
      smsCredits: updated.smsCredits,
      monthlyOrderLimit: updated.monthlyOrderLimit,
      subscriptionExpiresAt: updated.subscriptionExpiresAt?.toISOString() ?? null,
    },
  });
}
