"use client";

import Link from "next/link";
import BrandMark from "@/components/BrandMark";
import { useEffect, useRef, useState } from "react";

type Store = { name: string; slug: string };
type Product = {
  id: string;
  title: string;
  priceNpr: number;
  stockCount: number;
  variants: unknown;
  imageUrl: string | null;
  isActive: boolean;
};

type ProductForm = {
  title: string;
  priceNpr: string;
  stockCount: string;
  variants: string;
  imageUrl: string;
  isActive: boolean;
};

const emptyForm: ProductForm = {
  title: "",
  priceNpr: "",
  stockCount: "",
  variants: "",
  imageUrl: "",
  isActive: true,
};

function formFromProduct(product: Product): ProductForm {
  return {
    title: product.title,
    priceNpr: String(product.priceNpr),
    stockCount: String(product.stockCount),
    variants: Array.isArray(product.variants)
      ? product.variants.filter((value): value is string => typeof value === "string").join("\n")
      : "",
    imageUrl: product.imageUrl ?? "",
    isActive: product.isActive,
  };
}

export default function ProductsClient({ stores }: { stores: Store[] }) {
  const [storeSlug, setStoreSlug] = useState(stores[0].slug);
  const [products, setProducts] = useState<Product[]>([]);
  const [previewProduct, setPreviewProduct] = useState<Product | null>(null);
  const [form, setForm] = useState<ProductForm>(emptyForm);
  const [editingId, setEditingId] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [shareCopied, setShareCopied] = useState(false);
  const [origin, setOrigin] = useState("");
  const imageDialogRef = useRef<HTMLDialogElement>(null);
  const activeStore = stores.find((store) => store.slug === storeSlug) ?? stores[0];

  useEffect(() => {
    const dialog = imageDialogRef.current;
    if (!dialog) return;
    if (previewProduct && !dialog.open) dialog.showModal();
    if (!previewProduct && dialog.open) dialog.close();
  }, [previewProduct]);

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    fetch(`/api/products?storeSlug=${encodeURIComponent(storeSlug)}`, { cache: "no-store" })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error ?? "Could not load products.");
        if (active) setProducts(result.products);
      })
      .catch((loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : "Could not load products.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [storeSlug]);

  function setField<K extends keyof ProductForm>(key: K, value: ProductForm[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function startEditing(product: Product) {
    setEditingId(product.id);
    setForm(formFromProduct(product));
    setNotice("");
  }

  async function saveProduct(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    const payload = {
      storeSlug,
      title: form.title,
      priceNpr: Number(form.priceNpr),
      stockCount: Number(form.stockCount),
      variants: form.variants.split("\n").map((value) => value.trim()).filter(Boolean),
      imageUrl: form.imageUrl,
      isActive: form.isActive,
    };
    try {
      const response = await fetch("/api/products", {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, ...(editingId ? { productId: editingId } : {}) }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not save product.");
      setProducts((current) => editingId
        ? current.map((product) => product.id === editingId ? result.product : product)
        : [result.product, ...current]);
      setForm(emptyForm);
      setEditingId("");
      setNotice(editingId ? "Product updated." : "Product added to your store.");
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not save product.");
    } finally {
      setSaving(false);
    }
  }

  function copyStoreLink() {
    if (!navigator.clipboard) {
      setError("Clipboard access is unavailable. Copy the store link shown below.");
      return;
    }
    void navigator.clipboard.writeText(`${window.location.origin}/${activeStore.slug}`)
      .then(() => setShareCopied(true))
      .catch(() => setError("Could not copy the store link. Copy it from the address field instead."));
  }

  return (
    <main className="dashboard-page">
      <header className="dashboard-header">
        <Link className="brand" href="/"><BrandMark /> HamroCheckout</Link>
        <nav className="dashboard-nav">
          {stores.length > 1 && (
            <label className="store-switcher">
              <span className="sr-only">Choose store</span>
              <select value={storeSlug} onChange={(event) => {
                setStoreSlug(event.target.value);
                setEditingId("");
                setForm(emptyForm);
              }}>
                {stores.map((store) => <option value={store.slug} key={store.slug}>{store.name}</option>)}
              </select>
            </label>
          )}
          <Link className="dashboard-nav-link" href="/dashboard">Orders</Link>
          <Link className="dashboard-nav-link active" href="/dashboard/products">Products</Link>
          <Link className="dashboard-nav-link" href="/account/password">Password</Link>
          <Link className="signout-button" href={`/${activeStore.slug}`} target="_blank">View store</Link>
        </nav>
      </header>

      <div className="dashboard-shell">
        <div className="dashboard-heading">
          <div>
            <p className="dashboard-kicker">{activeStore.name} · Seller workspace</p>
            <h1>Products</h1>
            <p className="dashboard-subtitle">Add items and stock here; active, in-stock items appear on your customer link.</p>
          </div>
          <button className="export-button" type="button" onClick={copyStoreLink}>
            {shareCopied ? "Link copied" : "Copy store link"}
          </button>
        </div>

        <section className="store-link-card">
          <span>Your customer checkout link</span>
          <a href={`/${activeStore.slug}`} target="_blank" rel="noreferrer">{origin}/{activeStore.slug}</a>
        </section>
        {error && <p className="dashboard-alert" role="alert">{error}</p>}
        {notice && <p className="product-notice" role="status">{notice}</p>}

        <div className="products-workspace">
          <section className="products-list-panel">
            <div className="products-panel-heading"><h2>Your products</h2><span>{products.length} total</span></div>
            {loading ? <p className="orders-empty">Loading products…</p> : products.length ? (
              <div className="seller-product-list">
                {products.map((product) => (
                  <article className="seller-product" key={product.id}>
                    {product.imageUrl ? (
                      <button
                        className="product-art seller-product-image-button"
                        type="button"
                        aria-label={`View image for ${product.title}`}
                        onClick={() => setPreviewProduct(product)}
                      >
                        <img src={product.imageUrl} alt="" loading="lazy" />
                      </button>
                    ) : (
                      <div className="product-art"><span aria-hidden="true">＋</span></div>
                    )}
                    <div className="seller-product-info">
                      <strong>{product.title}</strong>
                      <span>Rs. {product.priceNpr.toLocaleString("en-IN")} · {product.stockCount} in stock</span>
                      <span className={product.isActive && product.stockCount > 0 ? "product-live" : "product-paused"}>
                        {product.stockCount === 0 ? "Sold out" : product.isActive ? "Visible in store" : "Hidden from store"}
                      </span>
                    </div>
                    <button className="product-edit-button" type="button" onClick={() => startEditing(product)}>Edit</button>
                  </article>
                ))}
              </div>
            ) : (
              <div className="orders-empty"><strong>No products yet</strong><span>Add your first product; it will appear on your checkout link.</span></div>
            )}
          </section>

          <section className="product-form-panel">
            <h2>{editingId ? "Update product" : "Add a product"}</h2>
            <form className="product-form" onSubmit={(event) => void saveProduct(event)}>
              <label>Product name<input value={form.title} onChange={(event) => setField("title", event.target.value)} required maxLength={120} placeholder="e.g. Handmade wool hat" /></label>
              <div className="product-form-row">
                <label>Price (NPR)<input value={form.priceNpr} onChange={(event) => setField("priceNpr", event.target.value)} type="number" min={1} max={10000000} step={1} required /></label>
                <label>Stock count<input value={form.stockCount} onChange={(event) => setField("stockCount", event.target.value)} type="number" min={0} max={1000000} step={1} required /></label>
              </div>
              <label>Variants <span className="field-note">Optional; one choice per line, e.g. Small, Medium, Large</span>
                <textarea value={form.variants} onChange={(event) => setField("variants", event.target.value)} rows={3} maxLength={2000} placeholder={"Small\nMedium\nLarge"} />
              </label>
              <label>Product photo URL <span className="field-note">Optional; use a public https image link</span>
                <input value={form.imageUrl} onChange={(event) => setField("imageUrl", event.target.value)} type="url" maxLength={2000} placeholder="https://…" />
              </label>
              <label className="product-active-toggle">
                <input type="checkbox" checked={form.isActive} onChange={(event) => setField("isActive", event.target.checked)} />
                Show product in my store
              </label>
              <div className="product-form-actions">
                <button className="advance-order" type="submit" disabled={saving}>{saving ? "Saving…" : editingId ? "Save changes" : "Add product"}</button>
                {editingId && <button className="product-cancel-button" type="button" onClick={() => { setEditingId(""); setForm(emptyForm); }}>Cancel</button>}
              </div>
            </form>
          </section>
        </div>
      </div>
      <dialog
        ref={imageDialogRef}
        className="app-dialog product-image-dialog"
        aria-labelledby="product-image-dialog-title"
        onCancel={(event) => {
          event.preventDefault();
          setPreviewProduct(null);
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) setPreviewProduct(null);
        }}
      >
        {previewProduct?.imageUrl && (
          <>
            <button
              className="product-image-dialog-close"
              type="button"
              autoFocus
              aria-label="Close image preview"
              onClick={() => setPreviewProduct(null)}
            >
              ×
            </button>
            <img src={previewProduct.imageUrl} alt={previewProduct.title} />
            <p id="product-image-dialog-title">{previewProduct.title}</p>
          </>
        )}
      </dialog>
    </main>
  );
}
