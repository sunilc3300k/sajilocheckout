import Link from "next/link";
import BrandMark from "@/components/BrandMark";
import PricingSection from "@/components/PricingSection";

export default function Home() {
  return (
    <main className="landing">
      <nav className="nav">
        <Link className="brand" href="/"><BrandMark /> HamroCheckout</Link>
        <div className="nav-actions">
          <a className="nav-dashboard-link nav-pricing-link" href="#pricing">Pricing</a>
          <Link className="nav-dashboard-link" href="/dashboard">Seller dashboard</Link>
          <Link className="button button-small" href="/demo">Open demo store</Link>
        </div>
      </nav>
      <section className="hero">
        <div className="hero-copy">
          <p className="eyebrow">Built for Nepal&apos;s social sellers</p>
          <h1>Turn social DMs into <em>orders.</em></h1>
          <p className="lead">Share one mobile-first checkout link. Collect delivery details, calculate the fee, and manage every order in one place.</p>
          <div className="hero-actions">
            <Link className="button" href="/demo">Try the demo</Link>
            <Link className="text-link" href="/dashboard">Open seller dashboard</Link>
            <a className="text-link" href="#how">See how it works</a>
          </div>
        </div>
        <div className="hero-card" aria-label="Demo checkout preview">
          <div className="phone">
            <div className="phone-top"><span className="store-dot">N</span><div><strong>Namaste Nepal</strong><small>Social storefront</small></div></div>
            <div className="product-preview">
              <div className="product-art">🧶</div>
              <div><strong>Handmade wool hat</strong><small>Rs. 1,250</small></div>
            </div>
            <div className="summary-preview">
              <span>Subtotal</span><strong>Rs. 1,250</strong>
              <span>Delivery</span><strong>Rs. 150</strong>
              <span className="total">Total</span><strong className="total">Rs. 1,400</strong>
            </div>
            <div className="fake-button">Place COD order</div>
          </div>
        </div>
      </section>
      <section className="steps" id="how">
        <article><b>01</b><h2>Add products</h2><p>Set prices, variants, stock, and delivery rules once.</p></article>
        <article><b>02</b><h2>Share your link</h2><p>Send buyers to a fast, no-login checkout.</p></article>
        <article><b>03</b><h2>Fulfill orders</h2><p>Track every sale from pending to delivered.</p></article>
      </section>
      <PricingSection />
    </main>
  );
}
