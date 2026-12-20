import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getEffectiveOrderLimit } from "@/lib/plans";
import DashboardClient from "./DashboardClient";

export default async function DashboardPage() {
  const session = await getSession();
  if (!session) redirect("/sign-in");

  const memberships = await getDb().storeMember.findMany({
    where: { userId: session.sub, store: { isActive: true } },
    select: { store: { select: { name: true, slug: true, monthlyOrderLimit: true, subscriptionExpiresAt: true } } },
  });
  const now = new Date();
  const stores = memberships.map(({ store }) => ({
    name: store.name,
    slug: store.slug,
    monthlyOrderLimit: getEffectiveOrderLimit(store.monthlyOrderLimit, store.subscriptionExpiresAt, now),
    planExpired: Boolean(store.subscriptionExpiresAt && store.subscriptionExpiresAt <= now),
  }));
  if (!stores.length) {
    return (
      <main className="signin-page">
        <section className="signin-card">
          <h1>No store access</h1>
          <p className="dashboard-subtitle">This seller account is not assigned to an active store.</p>
          <Link className="text-link" href="/">Return home</Link>
        </section>
      </main>
    );
  }
  return <DashboardClient stores={stores} />;
}
