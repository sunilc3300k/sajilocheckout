export type Product = {
  id: string;
  name: string;
  price: number;
  stock: number;
  emoji: string;
  variants?: string[];
  imageUrl?: string | null;
};

export const demoStore = {
  name: "Namaste Nepal",
  slug: "demo",
  valleyFee: 150,
  outsideValleyFee: 250,
  freeShippingAbove: 5000,
  overrides: {
    pokhara: 220,
    chitwan: 230,
    biratnagar: 300,
  } as Record<string, number>,
  products: [
    { id: "wool-hat", name: "Handmade wool hat", price: 1250, stock: 12, emoji: "ðŸ§¶" },
    { id: "dhaaka-bag", name: "Dhaka patterned bag", price: 1800, stock: 7, emoji: "ðŸ‘œ" },
    { id: "singing-bowl", name: "Mini singing bowl", price: 950, stock: 20, emoji: "ðŸ¥£" },
  ] satisfies Product[],
};

export function getDemoProduct(productId: string): Product | undefined {
  return demoStore.products.find((product) => product.id === productId);
}

