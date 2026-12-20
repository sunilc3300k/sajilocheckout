import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthError, getSession, requireAdmin } from "@/lib/auth";
import { getDb } from "@/lib/db";
import AdminClient from "./AdminClient";

export default async function AdminPage() {
  const session = await getSession();
  if (!session) redirect("/sign-in");

  try {
    await requireAdmin();
  } catch (error) {
    if (error instanceof AuthError) {
      return (
        <main className="signin-page">
          <section className="signin-card">
            <h1>Admin access required</h1>
            <p className="dashboard-subtitle">This account is not assigned the platform administrator role.</p>
            <Link className="text-link" href="/">Return home</Link>
          </section>
        </main>
      );
    }
    throw error;
  }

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
      include: { admin: { select: { fullName: true } } },
    }),
  ]);
  return (
    <AdminClient
      initialStores={stores.map((store) => ({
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
      }))}
      initialAuditLogs={auditLogs.map((log) => ({
        id: log.id,
        action: log.action,
        targetType: log.targetType,
        targetId: log.targetId,
        metadata: log.metadata,
        createdAt: log.createdAt.toISOString(),
        admin: log.admin.fullName,
      }))}
    />
  );
}
