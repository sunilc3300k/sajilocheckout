"use client";

import Link from "next/link";
import BrandMark from "@/components/BrandMark";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

type Store = {
  id: string;
  name: string;
  slug: string;
  isActive: boolean;
  smsCredits: number;
  monthlyOrderLimit: number;
  subscriptionExpiresAt: string | null;
  createdAt: string;
  productCount: number;
  orderCount: number;
  owner: { fullName: string; email: string } | null;
};

type AuditLog = {
  id: string;
  action: string;
  targetType: string;
  targetId: string;
  metadata: unknown;
  createdAt: string;
  admin: string;
};

type Customer = {
  name: string;
  phone: string;
  landmark: string;
  location: string;
  lastOrderTotal: number;
  lastOrderAt: string;
  storeName: string;
  storeSlug: string;
};

type Section = "overview" | "sellers" | "customers" | "plans" | "audit";

const navigation: { id: Section; label: string; icon: string }[] = [
  { id: "overview", label: "Overview", icon: "◫" },
  { id: "sellers", label: "Sellers", icon: "▣" },
  { id: "customers", label: "Customers", icon: "♧" },
  { id: "plans", label: "Plans & credits", icon: "◇" },
  { id: "audit", label: "Audit log", icon: "≡" },
];

const sectionContent: Record<Section, { title: string; subtitle: string }> = {
  overview: { title: "Platform overview", subtitle: "A live snapshot of stores, sellers, and platform activity." },
  sellers: { title: "Sellers", subtitle: "Review registered stores and control storefront access." },
  customers: { title: "Customers", subtitle: "Search recent customer contacts and their latest store orders." },
  plans: { title: "Plans & credits", subtitle: "Adjust monthly order allowances, plan expiry, and SMS credits." },
  audit: { title: "Audit log", subtitle: "Review recent platform changes made by administrators." },
};

function money(amount: number) {
  return `Rs. ${amount.toLocaleString("en-IN")}`;
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-NP", { day: "numeric", month: "short", year: "numeric" }).format(new Date(value));
}

export default function AdminClient({
  initialStores,
  initialAuditLogs,
}: {
  initialStores: Store[];
  initialAuditLogs: AuditLog[];
}) {
  const router = useRouter();
  const [activeSection, setActiveSection] = useState<Section>("overview");
  const [stores, setStores] = useState(initialStores);
  const [auditLogs, setAuditLogs] = useState(initialAuditLogs);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [customerSearch, setCustomerSearch] = useState("");
  const [customerQuery, setCustomerQuery] = useState("");
  const [customersLoading, setCustomersLoading] = useState(false);
  const [customersError, setCustomersError] = useState("");
  const [credits, setCredits] = useState<Record<string, string>>({});
  const [plans, setPlans] = useState<Record<string, { limit: string; expiry: string }>>({});
  const [savingId, setSavingId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const activeContent = sectionContent[activeSection];
  const activeStores = useMemo(() => stores.filter((store) => store.isActive).length, [stores]);
  const totalOrders = useMemo(() => stores.reduce((sum, store) => sum + store.orderCount, 0), [stores]);
  const totalProducts = useMemo(() => stores.reduce((sum, store) => sum + store.productCount, 0), [stores]);

  useEffect(() => {
    if (activeSection !== "customers") return;
    const controller = new AbortController();
    setCustomersLoading(true);
    setCustomersError("");
    const query = customerQuery ? `?q=${encodeURIComponent(customerQuery)}` : "";
    fetch(`/api/admin/customers${query}`, { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error ?? "Could not load customers.");
        setCustomers(result.customers);
      })
      .catch((loadError: unknown) => {
        if (!controller.signal.aborted) {
          setCustomersError(loadError instanceof Error ? loadError.message : "Could not load customers.");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setCustomersLoading(false);
      });
    return () => controller.abort();
  }, [activeSection, customerQuery]);

  async function refreshAuditLogs() {
    const response = await fetch("/api/admin/stores", { cache: "no-store" });
    const result = await response.json();
    if (response.ok) setAuditLogs(result.auditLogs);
  }

  async function updateStore(store: Store, update: { isActive?: boolean; smsCredits?: number }) {
    setSavingId(store.id);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/admin/stores", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ storeId: store.id, ...update }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not update store.");
      setStores((current) => current.map((item) => item.id === store.id ? { ...item, ...result.store } : item));
      await refreshAuditLogs();
      setNotice("Store settings saved and added to the audit log.");
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : "Could not update store.");
    } finally {
      setSavingId("");
    }
  }

  async function updatePlan(store: Store, plan: { limit: string; expiry: string }) {
    const monthlyOrderLimit = Number(plan.limit);
    if (!Number.isSafeInteger(monthlyOrderLimit) || monthlyOrderLimit < 1 || monthlyOrderLimit > 1000000) {
      setError("Monthly order limit must be between 1 and 1,000,000.");
      return;
    }
    setSavingId(store.id);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/admin/stores", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          storeId: store.id,
          monthlyOrderLimit,
          subscriptionExpiresAt: plan.expiry || null,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not update plan.");
      setStores((current) => current.map((item) => item.id === store.id ? { ...item, ...result.store } : item));
      await refreshAuditLogs();
      setNotice("Plan updated and recorded in the audit log.");
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : "Could not update plan.");
    } finally {
      setSavingId("");
    }
  }

  async function signOut() {
    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      if (!response.ok) throw new Error("Could not sign out.");
      router.replace("/sign-in");
      router.refresh();
    } catch (signOutError) {
      setError(signOutError instanceof Error ? signOutError.message : "Could not sign out.");
    }
  }

  return (
    <main className="admin-layout">
      <aside className="admin-sidebar">
        <Link className="admin-brand" href="/"><BrandMark /><strong>HamroCheckout</strong></Link>
        <div className="admin-workspace-label">PLATFORM WORKSPACE</div>
        <nav className="admin-side-nav" aria-label="Admin sections">
          {navigation.map((item) => (
            <button
              className={activeSection === item.id ? "admin-side-link selected" : "admin-side-link"}
              type="button"
              key={item.id}
              onClick={() => { setActiveSection(item.id); setError(""); setNotice(""); }}
            >
              <span className="admin-side-icon" aria-hidden="true">{item.icon}</span>
              <span>{item.label}</span>
              {item.id === "sellers" && <span className="admin-nav-count">{stores.length}</span>}
            </button>
          ))}
        </nav>
        <div className="admin-sidebar-footer">
          <div className="admin-account-badge"><span>HC</span><div><strong>Platform admin</strong><small>Administrator</small></div></div>
          <Link className="admin-footer-link" href="/account/password">Change password</Link>
          <button className="admin-footer-link admin-signout" type="button" onClick={() => void signOut()}>Sign out</button>
        </div>
      </aside>

      <section className="admin-main">
        <header className="admin-topbar">
          <div><span className="admin-topbar-mark">HC</span><span>Admin control center</span></div>
          <span className="admin-secure-pill"><span /> Secure workspace</span>
        </header>
        <div className="admin-content">
          <div className="admin-page-heading">
            <div><p className="admin-eyebrow">Platform operations</p><h1>{activeContent.title}</h1><p>{activeContent.subtitle}</p></div>
            <span className="admin-today">{formatDate(new Date().toISOString())}</span>
          </div>
          {error && <p className="dashboard-alert" role="alert">{error}</p>}
          {notice && <p className="product-notice" role="status">{notice}</p>}

          {activeSection === "overview" && (
            <>
              <section className="admin-metrics">
                <article><span>Registered sellers</span><strong>{stores.length}</strong><small>Stores on the platform</small></article>
                <article><span>Active storefronts</span><strong>{activeStores}</strong><small>Currently visible to buyers</small></article>
                <article><span>Orders received</span><strong>{totalOrders}</strong><small>Across all stores</small></article>
                <article><span>Products listed</span><strong>{totalProducts}</strong><small>Seller inventory items</small></article>
              </section>
              <div className="admin-overview-grid">
                <section className="admin-panel">
                  <div className="admin-panel-heading"><div><h2>Recent sellers</h2><p>Latest registered storefronts</p></div><button type="button" onClick={() => setActiveSection("sellers")}>View all</button></div>
                  {stores.length ? stores.slice(0, 5).map((store) => (
                    <article className="admin-overview-row" key={store.id}>
                      <span className="admin-store-avatar">{store.name.slice(0, 1).toUpperCase()}</span>
                      <div><strong>{store.name}</strong><small>{store.owner?.fullName ?? "Owner not assigned"} · /{store.slug}</small></div>
                      <span className={store.isActive ? "admin-status active" : "admin-status paused"}>{store.isActive ? "Active" : "Suspended"}</span>
                    </article>
                  )) : <p className="admin-empty">No sellers have registered yet.</p>}
                </section>
                <section className="admin-panel">
                  <div className="admin-panel-heading"><div><h2>Platform activity</h2><p>Recent audited changes</p></div><button type="button" onClick={() => setActiveSection("audit")}>Audit log</button></div>
                  {auditLogs.length ? auditLogs.slice(0, 5).map((log) => (
                    <article className="admin-activity-row" key={log.id}>
                      <span className="admin-activity-dot" />
                      <div><strong>{log.action.replaceAll(".", " ")}</strong><small>{log.admin} · {formatDate(log.createdAt)}</small></div>
                    </article>
                  )) : <p className="admin-empty">No admin activity yet.</p>}
                </section>
              </div>
            </>
          )}

          {activeSection === "sellers" && (
            <section className="admin-panel admin-table-panel">
              <div className="admin-panel-heading"><div><h2>Seller storefronts</h2><p>Activate or suspend public store links.</p></div><span className="admin-count-label">{stores.length} sellers</span></div>
              {stores.length ? stores.map((store) => (
                <article className="admin-seller-row" key={store.id}>
                  <span className="admin-store-avatar">{store.name.slice(0, 1).toUpperCase()}</span>
                  <div className="admin-seller-info">
                    <strong>{store.name}</strong>
                    <a href={`/${store.slug}`} target="_blank" rel="noreferrer">/{store.slug} ↗</a>
                    <small>{store.owner?.fullName ?? "Owner not assigned"}{store.owner?.email ? ` · ${store.owner.email}` : ""}</small>
                  </div>
                  <div className="admin-seller-stats"><span>{store.productCount}<small>Products</small></span><span>{store.orderCount}<small>Orders</small></span></div>
                  <span className={store.isActive ? "admin-status active" : "admin-status paused"}>{store.isActive ? "Active" : "Suspended"}</span>
                  <button className={store.isActive ? "admin-action-button suspend" : "admin-action-button activate"} type="button" disabled={savingId === store.id} onClick={() => void updateStore(store, { isActive: !store.isActive })}>
                    {savingId === store.id ? "Saving…" : store.isActive ? "Suspend" : "Activate"}
                  </button>
                </article>
              )) : <p className="admin-empty">No sellers have registered yet.</p>}
            </section>
          )}

          {activeSection === "customers" && (
            <section className="admin-panel admin-table-panel">
              <div className="admin-panel-heading"><div><h2>Recent customers</h2><p>Latest 100 unique customer phone numbers across stores.</p></div></div>
              <form className="admin-customer-search" onSubmit={(event) => { event.preventDefault(); setCustomerQuery(customerSearch.trim()); }}>
                <span aria-hidden="true">⌕</span>
                <input value={customerSearch} onChange={(event) => setCustomerSearch(event.target.value)} placeholder="Search name, phone, or landmark" aria-label="Search customers" />
                <button type="submit">Search</button>
              </form>
              {customersError && <p className="dashboard-alert" role="alert">{customersError}</p>}
              {customersLoading ? <p className="admin-empty">Loading customer records…</p> : customers.length ? (
                <div className="admin-customer-list">
                  {customers.map((customer) => (
                    <article className="admin-customer-row" key={customer.phone}>
                      <span className="admin-customer-avatar">{customer.name.slice(0, 1).toUpperCase()}</span>
                      <div className="admin-customer-info"><strong>{customer.name}</strong><a href={`tel:${customer.phone}`}>{customer.phone}</a><small>{customer.landmark} · {customer.location}</small></div>
                      <div className="admin-customer-last"><strong>{customer.storeName}</strong><small>{formatDate(customer.lastOrderAt)} · {money(customer.lastOrderTotal)}</small></div>
                    </article>
                  ))}
                </div>
              ) : <p className="admin-empty">{customerQuery ? "No customers match that search." : "No customer orders yet."}</p>}
            </section>
          )}

          {activeSection === "plans" && (
            <section className="admin-plan-grid">
              {stores.map((store) => (
                <article className="admin-plan-card" key={store.id}>
                  <div className="admin-plan-card-heading"><span className="admin-store-avatar">{store.name.slice(0, 1).toUpperCase()}</span><div><strong>{store.name}</strong><small>/{store.slug}</small></div><span className={store.subscriptionExpiresAt ? "admin-status active" : "admin-status free"}>{store.subscriptionExpiresAt ? "Custom plan" : "Free plan"}</span></div>
                  <form className="admin-plan-editor" onSubmit={(event) => {
                    event.preventDefault();
                    const plan = plans[store.id] ?? {
                      limit: String(store.monthlyOrderLimit),
                      expiry: store.subscriptionExpiresAt?.slice(0, 10) ?? "",
                    };
                    void updatePlan(store, plan);
                  }}>
                    <label>Orders per month<input type="number" min={1} max={1000000} step={1} value={plans[store.id]?.limit ?? String(store.monthlyOrderLimit)} onChange={(event) => setPlans((current) => ({ ...current, [store.id]: { limit: event.target.value, expiry: current[store.id]?.expiry ?? store.subscriptionExpiresAt?.slice(0, 10) ?? "" } }))} /></label>
                    <label>Plan expiry <span className="admin-label-hint">Blank means no expiry date</span><input type="date" value={plans[store.id]?.expiry ?? store.subscriptionExpiresAt?.slice(0, 10) ?? ""} onChange={(event) => setPlans((current) => ({ ...current, [store.id]: { limit: current[store.id]?.limit ?? String(store.monthlyOrderLimit), expiry: event.target.value } }))} /></label>
                    <button className="admin-primary-button" type="submit" disabled={savingId === store.id}>{savingId === store.id ? "Saving…" : "Save plan"}</button>
                  </form>
                  <form className="admin-credit-editor" onSubmit={(event) => {
                    event.preventDefault();
                    const amount = Number(credits[store.id] ?? store.smsCredits);
                    if (Number.isSafeInteger(amount) && amount >= 0) void updateStore(store, { smsCredits: amount });
                    else setError("SMS credits must be zero or a positive whole number.");
                  }}>
                    <label>SMS credit balance<input type="number" min={0} max={1000000} step={1} value={credits[store.id] ?? String(store.smsCredits)} onChange={(event) => setCredits((current) => ({ ...current, [store.id]: event.target.value }))} /></label>
                    <button className="admin-secondary-button" type="submit" disabled={savingId === store.id}>Update credits</button>
                  </form>
                  <p className="admin-plan-note">Current total order count: {store.orderCount}. Reaching the monthly limit does not disable buyer checkout.</p>
                </article>
              ))}
              {!stores.length && <p className="admin-empty">No store plans to manage.</p>}
            </section>
          )}

          {activeSection === "audit" && (
            <section className="admin-panel admin-table-panel">
              <div className="admin-panel-heading"><div><h2>Administrator audit trail</h2><p>Latest 30 recorded platform changes.</p></div><span className="admin-count-label">{auditLogs.length} events</span></div>
              {auditLogs.length ? auditLogs.map((log) => (
                <article className="admin-audit-row" key={log.id}>
                  <span className="admin-audit-mark">✓</span>
                  <div><strong>{log.action.replaceAll(".", " ")}</strong><small>{log.admin} · {formatDate(log.createdAt)}</small></div>
                  <span className="admin-audit-target">{log.targetType} · {log.targetId}</span>
                </article>
              )) : <p className="admin-empty">No admin changes recorded yet.</p>}
            </section>
          )}
        </div>
      </section>
    </main>
  );
}
