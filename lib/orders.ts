import { randomUUID } from "node:crypto";
import { getDemoProduct } from "@/lib/store";

export type OrderStatus = "pending" | "packed" | "dispatched" | "delivered";
export type PaymentMethod = "cod" | "wallet";
export type PaymentStatus = "cod_due" | "unpaid" | "paid";

export type OrderRecord = {
  id: string;
  storeSlug: string;
  createdAt: string;
  name: string;
  phone: string;
  landmark: string;
  zone: "inside_valley" | "outside_valley";
  locationKey: string;
  items: {
    productId: string;
    name: string;
    qty: number;
    unitPrice: number;
    imageUrl?: string;
    variant?: string;
  }[];
  subtotal: number;
  deliveryFee: number;
  total: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  status: OrderStatus;
  courier: string;
  trackingReference: string;
};

const sampleOrders: OrderRecord[] = [
  {
    id: "HC-2401",
    storeSlug: "demo",
    createdAt: new Date(Date.now() - 18 * 60 * 1000).toISOString(),
    name: "Aarav Shrestha",
    phone: "9812345678",
    landmark: "Near Patan Durbar Square",
    zone: "inside_valley",
    locationKey: "lalitpur",
    items: [{ productId: "wool-hat", name: "Handmade wool hat", qty: 1, unitPrice: 1250 }],
    subtotal: 1250,
    deliveryFee: 150,
    total: 1400,
    paymentMethod: "cod",
    paymentStatus: "cod_due",
    status: "pending",
    courier: "",
    trackingReference: "",
  },
  {
    id: "HC-2398",
    storeSlug: "demo",
    createdAt: new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString(),
    name: "Mira Gurung",
    phone: "9845671230",
    landmark: "Lakeside, near Hallan Chowk",
    zone: "outside_valley",
    locationKey: "pokhara",
    items: [{ productId: "dhaaka-bag", name: "Dhaka patterned bag", qty: 1, unitPrice: 1800 }],
    subtotal: 1800,
    deliveryFee: 220,
    total: 2020,
    paymentMethod: "wallet",
    paymentStatus: "unpaid",
    status: "pending",
    courier: "",
    trackingReference: "",
  },
  {
    id: "HC-2394",
    storeSlug: "demo",
    createdAt: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
    name: "Nisha Karki",
    phone: "9801234567",
    landmark: "Boudha Stupa gate",
    zone: "inside_valley",
    locationKey: "kathmandu",
    items: [
      { productId: "singing-bowl", name: "Mini singing bowl", qty: 1, unitPrice: 950 },
      { productId: "wool-hat", name: "Handmade wool hat", qty: 1, unitPrice: 1250 },
    ],
    subtotal: 2200,
    deliveryFee: 150,
    total: 2350,
    paymentMethod: "cod",
    paymentStatus: "cod_due",
    status: "dispatched",
    courier: "Pathao Parcel",
    trackingReference: "PP-10482",
  },
  {
    id: "HC-2387",
    storeSlug: "demo",
    createdAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
    name: "Suman Rai",
    phone: "9860123456",
    landmark: "Bharatpur bus park",
    zone: "outside_valley",
    locationKey: "chitwan",
    items: [{ productId: "singing-bowl", name: "Mini singing bowl", qty: 2, unitPrice: 950 }],
    subtotal: 1900,
    deliveryFee: 230,
    total: 2130,
    paymentMethod: "cod",
    paymentStatus: "cod_due",
    status: "delivered",
    courier: "Local courier",
    trackingReference: "LC-7781",
  },
];

const orderState = globalThis as typeof globalThis & {
  hamroCheckoutOrders?: OrderRecord[];
};

function getOrders() {
  orderState.hamroCheckoutOrders ??= sampleOrders;
  return orderState.hamroCheckoutOrders;
}

export function listOrders(storeSlug: string) {
  return getOrders()
    .filter((order) => order.storeSlug === storeSlug)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function createOrder(input: Omit<OrderRecord, "id" | "createdAt" | "status" | "courier" | "trackingReference">) {
  const orders = getOrders();
  let id: string;
  do {
    id = `HC-${randomUUID().slice(0, 6).toUpperCase()}`;
  } while (orders.some((order) => order.id === id));

  const order: OrderRecord = {
    ...input,
    id,
    createdAt: new Date().toISOString(),
    status: "pending",
    courier: "",
    trackingReference: "",
  };
  orders.push(order);
  return order;
}

const nextStatus: Record<OrderStatus, OrderStatus | null> = {
  pending: "packed",
  packed: "dispatched",
  dispatched: "delivered",
  delivered: null,
};

export function updateOrder(
  id: string,
  storeSlug: string,
  update: { status?: OrderStatus; paymentStatus?: "paid"; courier?: string; trackingReference?: string },
) {
  const order = getOrders().find((candidate) => candidate.id === id && candidate.storeSlug === storeSlug);
  if (!order) return { error: "Order not found.", status: 404 as const };

  if (update.paymentStatus === "paid") {
    if (order.paymentMethod !== "wallet" || order.paymentStatus !== "unpaid") {
      return { error: "This order is not awaiting wallet payment.", status: 409 as const };
    }
    order.paymentStatus = "paid";
    return { order };
  }

  if (!update.status || nextStatus[order.status] !== update.status) {
    return { error: "Orders must move to the next fulfilment status.", status: 409 as const };
  }
  if (order.paymentMethod === "wallet" && order.paymentStatus !== "paid") {
    return { error: "Confirm wallet payment before packing this order.", status: 409 as const };
  }
  if (update.status === "dispatched") {
    order.courier = update.courier?.trim() ?? "";
    order.trackingReference = update.trackingReference?.trim() ?? "";
  }
  order.status = update.status;
  return { order };
}

export function isOrderStatus(value: unknown): value is OrderStatus {
  return value === "pending" || value === "packed" || value === "dispatched" || value === "delivered";
}

export function isPaymentMethod(value: unknown): value is PaymentMethod {
  return value === "cod" || value === "wallet";
}

export function getProduct(productId: string) {
  return getDemoProduct(productId);
}
