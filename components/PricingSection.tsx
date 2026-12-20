"use client";

import Link from "next/link";
import { useState } from "react";

type Billing = "monthly" | "annual";

type Plan = {
  name: string;
  eyebrow: string;
  monthly: string;
  annual: string | null;
  cadence: string;
  cta: string;
  slug: string;
  highlight?: boolean;
  features: readonly string[];
};

const plans: readonly Plan[] = [
  {
    name: "Starter",
    eyebrow: "For getting started",
    monthly: "Free",
    annual: "Free",
    cadence: "Forever",
    cta: "Start free",
    slug: "starter",
    features: [
      "30 orders/month — resets every month",
      "Up to 15 active products",
      "COD + static QR upload",
      "1 owner",
    ],
  },
  {
    name: "Growth",
    eyebrow: "Most popular",
    monthly: "799",
    annual: "7,990",
    cadence: "per year",
    cta: "Choose Growth",
    slug: "growth",
    highlight: true,
    features: [
      "Up to 300 orders/month",
      "Up to 100 active products",
      "1-click courier CSV export",
      "1 owner + 1 staff",
    ],
  },
  {
    name: "Pro Live",
    eyebrow: "For growing brands",
    monthly: "1,499",
    annual: "14,990",
    cadence: "per year",
    cta: "Choose Pro Live",
    slug: "pro",
    features: [
      "Unlimited orders and products",
      "Automated eSewa/Khalti wallet verification",
      "Bulk order status updates",
      "1 owner + 3 staff",
      "Custom domain option",
    ],
  },
] as const;

export default function PricingSection() {
  const [billing, setBilling] = useState<Billing>("monthly");

  return (
    <section className="pricing" id="pricing" aria-labelledby="pricing-heading">
      <div className="pricing-heading">
        <div>
          <p className="eyebrow">Simple Nepal-ready pricing</p>
          <h2 id="pricing-heading">Start small. Scale without limits.</h2>
        </div>
        <div className="billing-toggle" aria-label="Billing period">
          <button
            type="button"
            aria-pressed={billing === "monthly"}
            className={billing === "monthly" ? "active" : ""}
            onClick={() => setBilling("monthly")}
          >
            Monthly
          </button>
          <button
            type="button"
            aria-pressed={billing === "annual"}
            className={billing === "annual" ? "active" : ""}
            onClick={() => setBilling("annual")}
          >
            Annual <span>2 months free</span>
          </button>
        </div>
      </div>

      <div className="pricing-grid">
        {plans.map((plan) => {
          const annualOnly = plan.annual === null;
          const showAnnual = billing === "annual" && !annualOnly;
          const price = showAnnual ? plan.annual : plan.monthly;
          const cadence =
            plan.slug === "starter"
              ? "Forever"
              : annualOnly
                ? "per month"
                : showAnnual
                  ? "per year"
                  : "per month";

          return (
            <article
              className={`pricing-card${plan.highlight ? " pricing-featured" : ""}`}
              key={plan.name}
            >
              {plan.highlight && <div className="popular-badge">Growth</div>}
              <div className="plan-heading">
                <p>{plan.eyebrow}</p>
                <h3>{plan.name}</h3>
              </div>
              <div className="plan-price" aria-label={`${plan.name}: NPR ${price} ${cadence}`}>
                {plan.slug === "starter" ? (
                  <strong>{price}</strong>
                ) : (
                  <>
                    <span>NPR</span>
                    <strong>{price}</strong>
                  </>
                )}
                <small>{cadence}</small>
              </div>
              <ul className="plan-features">
                {plan.features.map((feature) => (
                  <li key={feature}><span aria-hidden="true">✓</span>{feature}</li>
                ))}
              </ul>
              <Link
                className={`plan-cta${plan.highlight ? " plan-cta-primary" : ""}`}
                href={`/register?plan=${plan.slug}&billing=${annualOnly ? "monthly" : billing}`}
              >
                {plan.cta}
              </Link>
            </article>
          );
        })}
      </div>

      <p className="pricing-note">
        <strong>Buyer-friendly checkout:</strong> Buyers never need to log in to place an order.
      </p>
    </section>
  );
}
