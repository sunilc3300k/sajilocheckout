"use client";

import { useMemo, useState } from "react";
import type { Product } from "@/lib/store";
import { calculateDeliveryFee } from "@/lib/delivery";
import AlertDialog from "@/components/AlertDialog";
import BrandMark from "@/components/BrandMark";
import ProductImagePreview from "@/components/ProductImagePreview";

type Props = {
  storeSlug: string;
  storeName: string;
  products: Product[];
  delivery: {
    valleyFee: number;
    outsideValleyFee: number;
    freeShippingAbove: number | null;
    overrides: Record<string, number>;
  };
};

type CheckoutFields = {
  name: string;
  phone: string;
  landmark: string;
  zone: "inside_valley" | "outside_valley";
  locationKey: string;
  paymentMethod: "cod" | "wallet";
};

function money(amount: number) {
  return `Rs. ${amount.toLocaleString("en-IN")}`;
}

export default function CheckoutClient({ storeSlug, storeName, products, delivery }: Props) {
  const [cart, setCart] = useState<Record<string, number>>({});
  const [variants, setVariants] = useState<Record<string, string>>({});
  const [zone, setZone] = useState<"inside_valley" | "outside_valley">("inside_valley");
  const [location, setLocation] = useState("");
  const [checkoutFields, setCheckoutFields] = useState<CheckoutFields | null>(null);
  const [dialogKind, setDialogKind] = useState<"confirm" | "result" | "error" | null>(null);
  const [dialogTitle, setDialogTitle] = useState("");
  const [dialogMessage, setDialogMessage] = useState("");
  const [dialogTone, setDialogTone] = useState<"primary" | "danger" | "neutral">("primary");
  const [submitting, setSubmitting] = useState(false);

  const selectedProducts = useMemo(
    () => products.filter((product) => (cart[product.id] ?? 0) > 0),
    [cart, products],
  );
  const subtotal = useMemo(
    () => selectedProducts.reduce((sum, product) => sum + product.price * cart[product.id], 0),
    [cart, selectedProducts],
  );
  const fee = calculateDeliveryFee(subtotal, zone, location, delivery);
  const total = subtotal + fee;
  const count = Object.values(cart).reduce((sum, qty) => sum + qty, 0);

  function changeQty(product: Product, delta: number) {
    setCart((current) => {
      const next = Math.max(0, Math.min(product.stock, (current[product.id] ?? 0) + delta));
      return { ...current, [product.id]: next };
    });
  }

  function addProduct(product: Product) {
    if (product.variants?.length && !variants[product.id]) return;
    changeQty(product, 1);
  }

  function requestOrder(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setCheckoutFields({
      name: String(form.get("name") ?? ""),
      phone: String(form.get("phone") ?? ""),
      landmark: String(form.get("landmark") ?? ""),
      zone,
      locationKey: location,
      paymentMethod: form.get("payment") === "wallet" ? "wallet" : "cod",
    });
    setDialogTitle("Place your order?");
    setDialogMessage(`You’re ordering ${count} ${count === 1 ? "item" : "items"} for ${money(total)}, including ${fee === 0 ? "free delivery" : `${money(fee)} delivery`}. The store will receive your delivery details after you confirm.`);
    setDialogTone("primary");
    setDialogKind("confirm");
  }

  async function placeOrder() {
    if (!checkoutFields) return;
    const items = selectedProducts.map((product) => ({
      productId: product.id,
      qty: cart[product.id],
      ...(variants[product.id] ? { variant: variants[product.id] } : {}),
    }));

    setSubmitting(true);
    try {
      const response = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          storeSlug,
          items,
          ...checkoutFields,
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        setDialogTitle("We couldn’t place that order");
        setDialogMessage(result.error ?? "Please review your details and try again.");
        setDialogTone("danger");
        setDialogKind("error");
        return;
      }
      setCart({});
      setCheckoutFields(null);
      setDialogTitle(result.paymentStatus === "unpaid" ? "Order received — payment pending" : "Your order is confirmed");
      setDialogMessage(result.paymentStatus === "unpaid"
        ? `Order ${result.orderId} has been sent to the store. Your wallet payment has not been verified yet.`
        : `Order ${result.orderId} has been sent to the store. Thank you for shopping with ${storeName}.`);
      setDialogTone(result.paymentStatus === "unpaid" ? "neutral" : "primary");
      setDialogKind("result");
    } catch {
      setDialogTitle("Connection problem");
      setDialogMessage("Your order could not be submitted. Please check your connection and try again.");
      setDialogTone("danger");
      setDialogKind("error");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="checkout-page">
      <header className="checkout-header">
        <a className="brand" href="/"><BrandMark /> HamroCheckout</a>
        <span className="cart-pill"><span aria-hidden="true">▣</span> {count} {count === 1 ? "item" : "items"}</span>
      </header>

      <div className="checkout-grid">
        <section className="storefront">
          <div className="store-heading">
            <span className="store-logo">{storeName.slice(0, 1).toUpperCase()}</span>
            <div><p>WELCOME TO</p><h1>{storeName}</h1><span>Choose your favourites and get them delivered.</span></div>
          </div>
          <div className="catalog-heading">
            <div><p className="catalog-kicker">THE COLLECTION</p><h2>Shop products</h2></div>
            <span>{products.length} {products.length === 1 ? "item" : "items"}</span>
          </div>

          {products.length ? (
            <div className="product-list">
              {products.map((product) => {
                const quantity = cart[product.id] ?? 0;
                const productVariants = product.variants ?? [];
                const needsVariant = productVariants.length > 0;
                const canAdd = !needsVariant || Boolean(variants[product.id]);
                return (
                  <article className={quantity ? "product-card in-cart" : "product-card"} key={product.id}>
                    <div className="store-product-image">
                      <span className="product-image-fallback" aria-hidden="true">{product.emoji || "✧"}</span>
                      {product.imageUrl && (
                        <ProductImagePreview
                          className="store-product-image-preview"
                          imageUrl={product.imageUrl}
                          alt={product.name}
                        >
                          <img
                            src={product.imageUrl}
                            alt=""
                            loading="lazy"
                            onError={(event) => { event.currentTarget.style.display = "none"; }}
                          />
                        </ProductImagePreview>
                      )}
                      {quantity > 0 && <span className="in-cart-badge">In your cart</span>}
                    </div>
                    <div className="store-product-content">
                      <div className="store-product-copy">
                        <h3>{product.name}</h3>
                        <p>{money(product.price)}</p>
                      </div>
                      <p className="stock-caption">{product.stock} available</p>
                      {needsVariant && (
                        <label className="store-variant-select">
                          <span>Choose option</span>
                          <select
                            value={variants[product.id] ?? ""}
                            onChange={(event) => {
                              const value = event.target.value;
                              setVariants((current) => ({ ...current, [product.id]: value }));
                              if (!value && quantity > 0) {
                                setCart((current) => ({ ...current, [product.id]: 0 }));
                              }
                            }}
                          >
                            <option value="">Select a variant</option>
                            {productVariants.map((variant) => <option value={variant} key={variant}>{variant}</option>)}
                          </select>
                        </label>
                      )}
                      {quantity === 0 ? (
                        <button className="add-product-button" type="button" disabled={!canAdd} onClick={() => addProduct(product)}>
                          <span>{needsVariant && !canAdd ? "Choose an option" : "Add to cart"}</span>
                          <strong>{needsVariant && !canAdd ? "—" : "+"}</strong>
                        </button>
                      ) : (
                        <div className="store-qty-control" aria-label={`${product.name} quantity`}>
                          <button type="button" onClick={() => changeQty(product, -1)} aria-label={`Remove one ${product.name}`}>−</button>
                          <span>{quantity}</span>
                          <button type="button" onClick={() => changeQty(product, 1)} aria-label={`Add one ${product.name}`} disabled={quantity >= product.stock}>+</button>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="store-empty"><span>✧</span><strong>Nothing on the shelf just yet</strong><p>Please check back soon for new products.</p></div>
          )}
        </section>

        <aside className="order-panel">
          <div className="order-panel-heading"><span className="checkout-step">01</span><div><h2>Your order</h2><p>{count ? `${count} item${count === 1 ? "" : "s"} selected` : "Add something you love"}</p></div></div>
          {selectedProducts.length ? (
            <div className="cart-preview">
              {selectedProducts.map((product) => (
                <div className="cart-preview-row" key={product.id}>
                  <span>{product.name}{variants[product.id] ? ` · ${variants[product.id]}` : ""} <small>× {cart[product.id]}</small></span>
                  <strong>{money(product.price * cart[product.id])}</strong>
                </div>
              ))}
            </div>
          ) : <p className="cart-empty-hint">Your cart is empty. Add a product to get started.</p>}

          <form onSubmit={requestOrder}>
            <div className="form-section-label"><span>DELIVERY DETAILS</span></div>
            <label>Full name<input name="name" autoComplete="name" required placeholder="Your name" /></label>
            <label>Phone number<input name="phone" type="tel" autoComplete="tel-national" required inputMode="numeric" pattern="[0-9]{10}" maxLength={10} placeholder="98XXXXXXXX" title="Enter a 10-digit Nepali phone number" /></label>
            <fieldset>
              <legend>Delivery area</legend>
              <label className={zone === "inside_valley" ? "radio-card selected" : "radio-card"}>
                <input type="radio" name="zone" checked={zone === "inside_valley"} onChange={() => { setZone("inside_valley"); setLocation(""); }} />
                <span><strong>Inside Valley</strong><small>{money(delivery.valleyFee)}</small></span>
              </label>
              <label className={zone === "outside_valley" ? "radio-card selected" : "radio-card"}>
                <input type="radio" name="zone" checked={zone === "outside_valley"} onChange={() => setZone("outside_valley")} />
                <span><strong>Outside Valley</strong><small>Location based</small></span>
              </label>
            </fieldset>
            {zone === "outside_valley" && (
              <label>City / district
                <select value={location} onChange={(event) => setLocation(event.target.value)} required>
                  <option value="">Choose your location</option>
                  {Object.keys(delivery.overrides).map((key) => <option key={key} value={key}>{key[0].toUpperCase() + key.slice(1)}</option>)}
                  <option value="other">Other location</option>
                </select>
              </label>
            )}
            <label>Address landmark<input name="landmark" autoComplete="street-address" required maxLength={250} placeholder="Nearby place, street, or landmark" /></label>
            <div className="form-section-label"><span>PAYMENT METHOD</span></div>
            <div className="payment-row">
              <label><input type="radio" name="payment" value="cod" defaultChecked /><span>Cash on delivery</span></label>
              <label><input type="radio" name="payment" value="wallet" /><span>Digital wallet</span></label>
            </div>
            <div className="order-summary">
              <div><span>Subtotal</span><strong>{money(subtotal)}</strong></div>
              <div><span>Delivery</span><strong>{fee === 0 ? "Free" : money(fee)}</strong></div>
              <div className="grand-total"><span>Total</span><strong>{money(total)}</strong></div>
            </div>
            <button className="place-order" type="submit" disabled={count === 0 || submitting}>
              {submitting ? "Placing order…" : count ? `Place order · ${money(total)}` : "Add a product to continue"}
            </button>
            <p className="checkout-assurance"><span aria-hidden="true">✓</span> Your order details are shared only with this store.</p>
          </form>
        </aside>
      </div>
      <AlertDialog
        open={dialogKind !== null}
        title={dialogTitle}
        description={dialogMessage}
        confirmLabel={dialogKind === "confirm" ? "Confirm order" : "Done"}
        cancelLabel={dialogKind === "confirm" ? "Keep editing" : ""}
        tone={dialogTone}
        busy={submitting}
        onCancel={() => {
          setDialogKind(null);
          if (dialogKind === "confirm") setCheckoutFields(null);
        }}
        onConfirm={() => {
          if (dialogKind === "confirm") void placeOrder();
          else setDialogKind(null);
        }}
      />
    </main>
  );
}
