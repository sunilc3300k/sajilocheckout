# HamroCheckout

Last updated: 2026-12-21

HamroCheckout is a mobile-first, one-page checkout-link app for Nepali social-commerce sellers. It provides public store links, buyer checkout, seller product and order management, and a platform-admin console.

## Current Features

### Buyer storefront and checkout

- Demo storefront: `/demo`; registered stores use `/<store-slug>`.
- Products display their saved image URL or a visual fallback when no image is available.
- Buyers add products to a cart (first add sets quantity to 1), select variants, and adjust quantities up to available stock.
- Checkout collects a name, 10-digit Nepali phone number, delivery area, landmark, and payment method.
- Delivery fees are calculated on the server from the store's configured rates and location overrides.
- A confirmation dialog previews the item count and total before submission. The result dialog reports the order ID and, for wallet attempts, makes clear that payment is still unverified.
- Stock validation and reservation run with database order creation in a transaction. A sold-out item does not silently become a successful order.

### Seller workspace

- `/dashboard` provides order search and status filters for pending, packed, dispatched, and delivered orders.
- Order rows show customer contact, product thumbnails, item summary, delivery area, payment state, fulfilment status, and total. The detail panel includes item images, variants, quantities, delivery/payment details, and a fulfilment progress timeline.
- Sellers can confirm wallet payment, advance an order through its fulfilment statuses, enter courier/tracking details, and export order/address data as CSV.
- Confirmation dialogs protect sign-out, payment confirmation, and fulfilment updates.
- `/dashboard/products` lets sellers create and update products, set price, stock, variants, image URL, and visibility, and copy or open their public store link.
- Seller passwords require at least 8 characters.
- Seller registration collects a required 10-digit phone number, uses a browser-compatible checkout-slug pattern, and reports non-JSON API failures with an HTTP status. A Vercel signup outage caused by the missing `public.users` table has been resolved.

### Platform administration

- `/admin` is restricted to platform administrators and provides overview, seller, customer, plans/credits, and audit-log sections.
- Admins can manage store activation and plan/order limits, subscription expiry, and SMS credits.
- The monthly order limit is a soft paywall: reaching it notifies the seller without disabling the buyer checkout link.

## Data and Integrations

- PostgreSQL with Prisma stores users, stores, memberships, products, delivery overrides, orders, and admin audit events.
- Product images currently use public image URLs; direct photo upload and compression are not implemented.
- New order items retain the product image URL at purchase time. Older order records can use the current product image where available.
- Wallet payments are recorded as unpaid until a seller manually confirms receipt. eSewa, Khalti, Fonepay, and automated payment verification are not integrated.
- Courier CSV export is available; courier APIs, SMS, and WhatsApp notifications are not integrated.

## Run and Verify Locally

Start the development server:

```bash
npm run dev
```

Open `http://localhost:3000/`, then use `/demo` for the sample buyer storefront. Registered buyer links use `http://localhost:3000/<store-slug>`. Seller and admin pages require the corresponding signed-in account.

The latest production build and TypeScript check passed with:

```bash
npm run build
```

Database commands are available as `npm run db:validate`, `npm run db:deploy`, and `npm run db:generate`. Run `npm run db:deploy` against the deployment database to apply checked-in migrations before accepting production registrations. Local database and session configuration is kept in environment files; do not commit secrets.

## Key Files

- `ProjectOverview.rtf` - original product and architecture specification
- `app/[storeSlug]/page.tsx`, `app/[storeSlug]/CheckoutClient.tsx` - public storefront and buyer checkout
- `app/api/orders/route.ts` - server-side order validation, pricing, stock reservation, and fulfilment updates
- `lib/orders.ts` - order types and demo order helpers
- `app/dashboard/DashboardClient.tsx` - seller order management
- `app/dashboard/products/ProductsClient.tsx` - seller product management
- `app/admin/` and `app/api/admin/` - platform administration
- `components/AlertDialog.tsx` - shared accessible confirmation/result dialog
- `prisma/schema.prisma` and `prisma/migrations/` - database schema and migrations
- `lib/auth.ts`, `lib/db.ts`, `lib/plans.ts`, `lib/delivery.ts` - authorization, database, plan, and delivery helpers
- `app/globals.css` - responsive application styling
