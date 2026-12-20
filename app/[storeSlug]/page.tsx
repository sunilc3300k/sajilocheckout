import { notFound } from "next/navigation";
import CheckoutClient from "./CheckoutClient";
import { demoStore } from "@/lib/store";
import { getDb } from "@/lib/db";

export default async function StorePage({ params }: { params: Promise<{ storeSlug: string }> }) {
  const { storeSlug } = await params;
  if (storeSlug === demoStore.slug) {
    return (
      <CheckoutClient
        storeSlug={demoStore.slug}
        storeName={demoStore.name}
        products={demoStore.products}
        delivery={{
          valleyFee: demoStore.valleyFee,
          outsideValleyFee: demoStore.outsideValleyFee,
          freeShippingAbove: demoStore.freeShippingAbove,
          overrides: demoStore.overrides,
        }}
      />
    );
  }

  const store = await getDb().store.findUnique({
    where: { slug: storeSlug },
    include: {
      products: { where: { isActive: true, stockCount: { gt: 0 } }, orderBy: { createdAt: "desc" } },
      deliveryOverrides: true,
    },
  });
  if (!store?.isActive) notFound();

  const overrides = Object.fromEntries(
    store.deliveryOverrides.map((override) => [override.locationKey, override.feeNpr]),
  );
  return (
    <CheckoutClient
      storeSlug={store.slug}
      storeName={store.name}
      products={store.products.map((product) => ({
        id: product.id,
        name: product.title,
        price: product.priceNpr,
        stock: product.stockCount,
        emoji: "",
        variants: Array.isArray(product.variants)
          ? product.variants.filter((variant): variant is string => typeof variant === "string")
          : [],
        imageUrl: product.imageUrl,
      }))}
      delivery={{
        valleyFee: store.valleyFeeNpr,
        outsideValleyFee: store.outsideValleyDefaultNpr,
        freeShippingAbove: store.freeShippingAboveNpr,
        overrides,
      }}
    />
  );
}
