"use client";

import Link from "next/link";
import BrandMark from "@/components/BrandMark";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import type { OrderRecord, OrderStatus } from "@/lib/orders";
import AlertDialog from "@/components/AlertDialog";

const statuses: { value: "all" | OrderStatus; label: string }[] = [
  { value: "all", label: "All orders" },
  { value: "pending", label: "Pending" },
  { value: "packed", label: "Packed" },
  { value: "dispatched", label: "Dispatched" },
  { value: "delivered", label: "Delivered" },
];

const statusLabels: Record<OrderStatus, string> = {
  pending: "Pending",
  packed: "Packed",
  dispatched: "Dispatched",
  delivered: "Delivered",
};

const nextStatus: Partial<Record<OrderStatus, OrderStatus>> = {
  pending: "packed",
  packed: "dispatched",
  dispatched: "delivered",
};

const fulfillmentSteps: { status: OrderStatus; label: string }[] = [
  { status: "pending", label: "Pending" },
  { status: "packed", label: "Packed" },
  { status: "dispatched", label: "Dispatched" },
  { status: "delivered", label: "Delivered" },
];

function money(amount: number) {
  return `Rs. ${amount.toLocaleString("en-IN")}`;
}

function orderReference(id: string) {
  return id.startsWith("HC-") ? id : `HC-${id.slice(0, 8).toUpperCase()}`;
}

function orderItemCount(order: OrderRecord) {
  return order.items.reduce((sum, item) => sum + item.qty, 0);
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-NP", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value));
}

function exportCsv(orders: OrderRecord[]) {
  const columns = [
    "Order ID", "Date", "Customer", "Phone", "Address", "Zone", "City",
    "Items", "Payment method", "Payment status", "Order status", "Subtotal (NPR)",
    "Delivery fee (NPR)", "Total (NPR)", "Courier", "Tracking reference",
  ];
  const escape = (value: string | number) => `"${String(value).replaceAll('"', '""')}"`;
  const lines = orders.map((order) => [
    orderReference(order.id),
    new Date(order.createdAt).toLocaleString("en-NP"),
    order.name,
    order.phone,
    order.landmark,
    order.zone === "inside_valley" ? "Inside Valley" : "Outside Valley",
    order.locationKey,
    order.items.map((item) => `${item.name} x${item.qty}`).join("; "),
    order.paymentMethod === "cod" ? "Cash on delivery" : "Digital wallet",
    order.paymentStatus === "cod_due" ? "COD due" : order.paymentStatus,
    statusLabels[order.status],
    order.subtotal,
    order.deliveryFee,
    order.total,
    order.courier,
    order.trackingReference,
  ].map(escape).join(","));
  const csv = `\uFEFF${[columns.map(escape).join(","), ...lines].join("\r\n")}`;
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "hamrocheckout-orders.csv";
  link.click();
  URL.revokeObjectURL(url);
}

type Props = {
  stores: { name: string; slug: string; monthlyOrderLimit: number; planExpired: boolean }[];
};

export default function DashboardClient({ stores }: Props) {
  const router = useRouter();
  const [storeSlug, setStoreSlug] = useState(stores[0]?.slug ?? "");
  const activeStore = stores.find((store) => store.slug === storeSlug) ?? stores[0];
  const [reloadIndex, setReloadIndex] = useState(0);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [filter, setFilter] = useState<"all" | OrderStatus>("all");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const [courier, setCourier] = useState("");
  const [trackingReference, setTrackingReference] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [pendingUpdate, setPendingUpdate] = useState<{ status?: OrderStatus; paymentStatus?: "paid" } | null>(null);
  const [signOutDialogOpen, setSignOutDialogOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    async function loadOrders() {
      try {
        const response = await fetch(`/api/orders?storeSlug=${encodeURIComponent(storeSlug)}`, { cache: "no-store" });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error ?? "Could not load orders.");
        if (!active) return;
        setOrders(result.orders);
        setSelectedId(result.orders[0]?.id ?? "");
        setError("");
      } catch (loadError) {
        if (active) setError(loadError instanceof Error ? loadError.message : "Could not load orders.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadOrders();
    return () => { active = false; };
  }, [reloadIndex, storeSlug]);

  const visibleOrders = useMemo(() => {
    const query = search.trim().toLowerCase();
    return orders.filter((order) => {
      const matchesStatus = filter === "all" || order.status === filter;
      const matchesQuery = !query || [order.id, order.name, order.phone, order.landmark]
        .some((value) => value.toLowerCase().includes(query));
      return matchesStatus && matchesQuery;
    });
  }, [filter, orders, search]);

  const selectedOrder = visibleOrders.find((order) => order.id === selectedId) ?? visibleOrders[0];
  const currentProgress = selectedOrder
    ? fulfillmentSteps.findIndex((step) => step.status === selectedOrder.status)
    : -1;
  const weekTotal = orders
    .filter((order) => Date.now() - new Date(order.createdAt).getTime() < 7 * 24 * 60 * 60 * 1000)
    .reduce((sum, order) => sum + order.total, 0);
  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);
  const ordersThisMonth = orders.filter((order) => new Date(order.createdAt) >= monthStart).length;
  const orderLimit = activeStore?.monthlyOrderLimit ?? 20;

  async function updateOrder(update: { status?: OrderStatus; paymentStatus?: "paid" }) {
    if (!selectedOrder) return;
    setSaving(true);
    setError("");
    try {
      const response = await fetch("/api/orders", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: selectedOrder.id,
          storeSlug,
          ...update,
          ...(update.status === "dispatched" ? { courier, trackingReference } : {}),
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not update the order.");
      setOrders((current) => current.map((order) => order.id === result.order.id ? result.order : order));
      setCourier("");
      setTrackingReference("");
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : "Could not update the order.");
    } finally {
      setSaving(false);
    }
  }

  async function signOut() {
    setSigningOut(true);
    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      if (!response.ok) throw new Error("Could not sign out.");
      setSignOutDialogOpen(false);
      router.replace("/sign-in");
      router.refresh();
    } catch (signOutError) {
      setError(signOutError instanceof Error ? signOutError.message : "Could not sign out.");
      setSignOutDialogOpen(false);
    } finally {
      setSigningOut(false);
    }
  }

  async function confirmOrderUpdate() {
    if (!pendingUpdate) return;
    const update = pendingUpdate;
    setPendingUpdate(null);
    await updateOrder(update);
  }

  const activeStoreName = activeStore?.name ?? "Store";

  return (
    <main className="dashboard-page">
      <header className="dashboard-header">
        <Link className="brand" href="/"><BrandMark /> HamroCheckout</Link>
        <nav className="dashboard-nav">
          {stores.length > 1 && (
            <label className="store-switcher">
              <span className="sr-only">Choose store</span>
              <select value={storeSlug} onChange={(event) => {
                setLoading(true);
                setOrders([]);
                setSelectedId("");
                setStoreSlug(event.target.value);
              }}>
                {stores.map((store) => <option value={store.slug} key={store.slug}>{store.name}</option>)}
              </select>
            </label>
          )}
          <Link className="dashboard-nav-link active" href="/dashboard">Orders</Link>
          <Link className="dashboard-nav-link" href="/dashboard/products">Products</Link>
          <Link className="dashboard-nav-link" href="/account/password">Password</Link>
          <span className="seller-avatar" aria-label={`${activeStoreName} seller`}>{activeStoreName.slice(0, 1).toUpperCase()}</span>
          <button className="signout-button" type="button" onClick={() => setSignOutDialogOpen(true)}>Sign out</button>
        </nav>
      </header>

      <div className="dashboard-shell">
        <div className="dashboard-heading">
          <div>
            <p className="dashboard-kicker">{activeStoreName} · Seller workspace</p>
            <h1>Orders</h1>
            <p className="dashboard-subtitle">Track, pack, and dispatch your customer orders.</p>
          </div>
          <button className="export-button" type="button" onClick={() => exportCsv(visibleOrders)} disabled={!visibleOrders.length}>
            <span aria-hidden="true">↓</span> Export {filter === "all" ? "orders" : filter}
          </button>
        </div>

        <section className="dashboard-metrics" aria-label="Order summary">
          <article><span>Total orders</span><strong>{orders.length}</strong><small>Across all statuses</small></article>
          <article><span>Needs attention</span><strong>{orders.filter((order) => order.status === "pending").length}</strong><small>Pending fulfilment</small></article>
          <article><span>In transit</span><strong>{orders.filter((order) => order.status === "dispatched").length}</strong><small>Dispatched orders</small></article>
          <article><span>Order value · 7 days</span><strong>{money(weekTotal)}</strong><small>Based on order totals</small></article>
        </section>

        {error && <p className="dashboard-alert" role="alert">{error}</p>}
        {(ordersThisMonth >= orderLimit || activeStore?.planExpired) && (
          <aside className="plan-notice" role="status">
            <strong>{activeStore?.planExpired ? "Your subscription has expired" : "You’ve reached this month’s order limit"}</strong>
            <span>
              {ordersThisMonth} of {orderLimit} orders this month. Your checkout link stays live and customer orders will continue to be saved.
              Contact HamroCheckout support to review plan options.
            </span>
          </aside>
        )}

        <section className="orders-workspace" aria-label="Manage orders">
          <div className="orders-list-panel">
            <div className="orders-toolbar">
              <label className="order-search">
                <span aria-hidden="true">⌕</span>
                <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search name, phone, order..." aria-label="Search orders" />
              </label>
              <button className="refresh-button" type="button" onClick={() => setReloadIndex((current) => current + 1)} aria-label="Refresh orders">↻</button>
            </div>
            <div className="order-tabs" role="tablist" aria-label="Filter by status">
              {statuses.map((status) => (
                <button
                  type="button"
                  role="tab"
                  aria-selected={filter === status.value}
                  className={filter === status.value ? "order-tab active" : "order-tab"}
                  key={status.value}
                  onClick={() => setFilter(status.value)}
                >
                  {status.label}
                  <span>{status.value === "all" ? orders.length : orders.filter((order) => order.status === status.value).length}</span>
                </button>
              ))}
            </div>

            {loading ? (
              <p className="orders-empty">Loading orders…</p>
            ) : visibleOrders.length ? (
              <div className="order-rows">
                {visibleOrders.map((order) => (
                  <button
                    className={selectedOrder?.id === order.id ? "order-row selected" : "order-row"}
                    key={order.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(order.id);
                      setCourier(order.courier);
                      setTrackingReference(order.trackingReference);
                    }}
                  >
                    <span className="order-row-top">
                      <span className="order-customer-block"><strong>{order.name}</strong><small>{order.phone}</small></span>
                      <time>{formatDate(order.createdAt)}</time>
                    </span>
                    <span className="order-row-middle">
                      <span className="order-row-product">
                        <span className="order-product-images" aria-hidden="true">
                          {order.items.slice(0, 2).map((item) => (
                            <span className="order-product-thumb" key={item.productId}>
                              {item.imageUrl
                                ? <img src={item.imageUrl} alt="" loading="lazy" />
                                : <span>{item.name.slice(0, 1).toUpperCase()}</span>}
                            </span>
                          ))}
                          {order.items.length > 2 && <small>+{order.items.length - 2}</small>}
                        </span>
                        <span className="order-item-summary">
                          <strong>{order.items[0]?.name ?? "Order items"}</strong>
                          <small>
                            {orderReference(order.id)} · {orderItemCount(order)} {orderItemCount(order) === 1 ? "item" : "items"}
                            {" · "}{order.locationKey ? `${order.locationKey}, ` : ""}{order.zone === "inside_valley" ? "Inside Valley" : "Outside Valley"}
                          </small>
                        </span>
                      </span>
                      <strong>{money(order.total)}</strong>
                    </span>
                    <span className="order-row-bottom">
                      <span className={`status-pill status-${order.status}`}>{statusLabels[order.status]}</span>
                      <span className={order.paymentStatus === "unpaid" ? "payment-unpaid" : "payment-note"}>
                        {order.paymentStatus === "unpaid" ? "Wallet unpaid" : order.paymentMethod === "cod" ? "Cash on delivery" : "Wallet paid"}
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <div className="orders-empty"><strong>No orders found</strong><span>Try another search or status filter.</span></div>
            )}
          </div>

          {selectedOrder ? (
            <aside className="order-detail">
              <div className="detail-heading">
                <div><span className="detail-label">ORDER DETAILS</span><h2>{orderReference(selectedOrder.id)}</h2></div>
                <span className={`status-pill status-${selectedOrder.status}`}>{statusLabels[selectedOrder.status]}</span>
              </div>
              <p className="detail-date">Placed {formatDate(selectedOrder.createdAt)}</p>
              <ol className="order-progress" aria-label="Order fulfillment progress">
                {fulfillmentSteps.map((step, index) => (
                  <li
                    className={`progress-step${index < currentProgress ? " complete" : index === currentProgress ? " current" : ""}`}
                    key={step.status}
                    aria-current={index === currentProgress ? "step" : undefined}
                  >
                    <span>{index < currentProgress ? "✓" : index + 1}</span>
                    <small>{step.label}</small>
                  </li>
                ))}
              </ol>
              <section className="detail-section">
                <h3>Customer</h3>
                <strong>{selectedOrder.name}</strong>
                <a href={`tel:${selectedOrder.phone}`}>{selectedOrder.phone}</a>
                <p>{selectedOrder.landmark}<br />{selectedOrder.locationKey ? `${selectedOrder.locationKey}, ` : ""}{selectedOrder.zone === "inside_valley" ? "Inside Valley" : "Outside Valley"}</p>
              </section>
              <section className="detail-section">
                <h3>Items</h3>
                {selectedOrder.items.map((item) => (
                  <div className="detail-item" key={item.productId}>
                    <span className="detail-item-image">
                      {item.imageUrl
                        ? <img src={item.imageUrl} alt="" loading="lazy" />
                        : <span>{item.name.slice(0, 1).toUpperCase()}</span>}
                    </span>
                    <span className="detail-item-copy">
                      <strong>{item.name}{item.variant ? ` · ${item.variant}` : ""}</strong>
                      <small>{item.qty} × {money(item.unitPrice)}</small>
                    </span>
                    <strong className="detail-item-price">{money(item.unitPrice * item.qty)}</strong>
                  </div>
                ))}
                <div className="detail-total"><span>Subtotal</span><span>{money(selectedOrder.subtotal)}</span></div>
                <div className="detail-total"><span>Delivery</span><span>{money(selectedOrder.deliveryFee)}</span></div>
                <div className="detail-total total-strong"><strong>Total</strong><strong>{money(selectedOrder.total)}</strong></div>
              </section>
              <section className="detail-section payment-detail">
                <h3>Payment</h3>
                <span>{selectedOrder.paymentMethod === "cod" ? "Cash on delivery" : "Digital wallet"}</span>
                <strong className={selectedOrder.paymentStatus === "unpaid" ? "payment-unpaid" : ""}>
                  {selectedOrder.paymentStatus === "cod_due" ? "Collect on delivery" : selectedOrder.paymentStatus === "unpaid" ? "Unpaid" : "Paid"}
                </strong>
                {selectedOrder.paymentStatus === "unpaid" && (
                  <button className="confirm-payment" type="button" disabled={saving} onClick={() => setPendingUpdate({ paymentStatus: "paid" })}>
                    Confirm payment received
                  </button>
                )}
              </section>
              {selectedOrder.status === "dispatched" && (
                <section className="detail-section courier-summary">
                  <h3>Courier</h3>
                  <p>{selectedOrder.courier || "Courier not added"}{selectedOrder.trackingReference ? ` · ${selectedOrder.trackingReference}` : ""}</p>
                </section>
              )}
              {nextStatus[selectedOrder.status] && (
                <div className="detail-actions">
                  {nextStatus[selectedOrder.status] === "dispatched" && (
                    <div className="courier-fields">
                      <label>Courier name<input value={courier} onChange={(event) => setCourier(event.target.value)} placeholder="e.g. Local courier" /></label>
                      <label>Tracking / reference<input value={trackingReference} onChange={(event) => setTrackingReference(event.target.value)} placeholder="Optional" /></label>
                    </div>
                  )}
                  {selectedOrder.paymentMethod === "wallet" && selectedOrder.paymentStatus !== "paid" ? (
                    <p className="payment-blocked">Confirm wallet payment before packing this order.</p>
                  ) : (
                    <button className="advance-order" type="button" disabled={saving} onClick={() => setPendingUpdate({ status: nextStatus[selectedOrder.status] })}>
                      {saving ? "Saving…" : `Mark ${nextStatus[selectedOrder.status]}`}
                    </button>
                  )}
                </div>
              )}
            </aside>
          ) : (
            <aside className="order-detail detail-placeholder">Select an order to view its details.</aside>
          )}
        </section>
      </div>
      <AlertDialog
        open={signOutDialogOpen}
        title="Sign out of your seller account?"
        description="You can sign back in anytime to manage products and customer orders."
        confirmLabel="Sign out"
        tone="danger"
        busy={signingOut}
        onCancel={() => setSignOutDialogOpen(false)}
        onConfirm={() => void signOut()}
      />
      <AlertDialog
        open={pendingUpdate !== null}
        title={pendingUpdate?.paymentStatus ? "Confirm wallet payment?" : `Move order to ${pendingUpdate?.status ?? ""}?`}
        description={pendingUpdate?.paymentStatus
          ? `Confirm that you received the wallet payment for ${selectedOrder ? orderReference(selectedOrder.id) : "this order"}.`
          : `This will update ${selectedOrder ? orderReference(selectedOrder.id) : "this order"} to ${pendingUpdate?.status ?? "the next status"}. You can continue tracking it from your orders list.`}
        confirmLabel={pendingUpdate?.paymentStatus ? "Payment received" : "Update order"}
        onCancel={() => setPendingUpdate(null)}
        onConfirm={() => void confirmOrderUpdate()}
      />
    </main>
  );
}
