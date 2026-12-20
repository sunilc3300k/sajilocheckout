export function calculateDeliveryFee(
  subtotal: number,
  zone: "inside_valley" | "outside_valley",
  locationKey: string,
  store: {
    valleyFee: number;
    outsideValleyFee: number;
    freeShippingAbove: number | null;
    overrides: Record<string, number>;
  },
) {
  if (store.freeShippingAbove && subtotal >= store.freeShippingAbove) return 0;
  if (zone === "inside_valley") return store.valleyFee;
  return store.overrides[locationKey] ?? store.outsideValleyFee;
}
