import { NextResponse } from "next/server";
import type { Order as DbOrder, Prisma } from "@prisma/client";
import { AuthError, requireStoreSlugAccess } from "@/lib/auth";
import { calculateDeliveryFee } from "@/lib/delivery";
import { getDb } from "@/lib/db";
import {
  createOrder,
  getProduct,
  isOrderStatus,
  isPaymentMethod,
  listOrders,
  type OrderRecord,
  type OrderStatus,
  updateOrder,
} from "@/lib/orders";
import { demoStore } from "@/lib/store";

type JsonOrderItem = OrderRecord["items"][number];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseItems(value: unknown) {
  if (!Array.isArray(value) || value.length === 0 || value.length > 50) return null;
  const parsed: { productId: string; qty: number; variant: string }[] = [];
  const seen = new Set<string>();
  for (const item of value) {
    if (!isRecord(item) ||
        typeof item.productId !== "string" ||
        !Number.isSafeInteger(item.qty) || typeof item.qty !== "number" ||
        item.qty < 1 || item.qty > 100 ||
        (item.variant !== undefined && (typeof item.variant !== "string" || item.variant.length > 60)) ||
        seen.has(item.productId)) {
      return null;
    }
    seen.add(item.productId);
    parsed.push({ productId: item.productId, qty: item.qty, variant: typeof item.variant === "string" ? item.variant : "" });
  }
  return parsed;
}

function parseCustomer(body: Record<string, unknown>) {
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const phone = typeof body.phone === "string" ? body.phone.trim() : "";
  const landmark = typeof body.landmark === "string" ? body.landmark.trim() : "";
  const locationKey = typeof body.locationKey === "string" ? body.locationKey.trim().toLowerCase() : "";
  if (!name || name.length > 100 || !/^[0-9]{10}$/.test(phone) || !landmark || landmark.length > 250 ||
      locationKey.length > 80 || (body.zone !== "inside_valley" && body.zone !== "outside_valley") ||
      (body.paymentMethod !== "cod" && body.paymentMethod !== "wallet")) {
    return null;
  }
  return {
    name,
    phone,
    landmark,
    locationKey,
    zone: body.zone as "inside_valley" | "outside_valley",
    paymentMethod: body.paymentMethod as "cod" | "wallet",
  };
}

function mapStatus(status: DbOrder["status"]): OrderStatus {
  switch (status) {
    case "PENDING": return "pending";
    case "PACKED": return "packed";
    case "DISPATCHED": return "dispatched";
    case "DELIVERED": return "delivered";
  }
}

function parseDbItems(value: Prisma.JsonValue): JsonOrderItem[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (!isRecord(item) || typeof item.productId !== "string" || typeof item.name !== "string" ||
        typeof item.qty !== "number" || typeof item.unitPrice !== "number") return [];
    return [{
      productId: item.productId,
      name: item.name,
      qty: item.qty,
      unitPrice: item.unitPrice,
      ...(typeof item.imageUrl === "string" && item.imageUrl ? { imageUrl: item.imageUrl } : {}),
      ...(typeof item.variant === "string" && item.variant ? { variant: item.variant } : {}),
    }];
  });
}

function toOrderRecord(order: DbOrder, storeSlug: string): OrderRecord {
  return {
    id: order.id,
    storeSlug,
    createdAt: order.createdAt.toISOString(),
    name: order.customerName,
    phone: order.customerPhone,
    landmark: order.landmark,
    zone: order.zone === "INSIDE_VALLEY" ? "inside_valley" : "outside_valley",
    locationKey: order.locationKey ?? "",
    items: parseDbItems(order.items),
    subtotal: order.subtotalNpr,
    deliveryFee: order.deliveryFeeNpr,
    total: order.totalNpr,
    paymentMethod: order.paymentMethod === "COD" ? "cod" : "wallet",
    paymentStatus: order.paymentStatus === "PAID" ? "paid" : order.paymentStatus === "UNPAID" ? "unpaid" : "cod_due",
    status: mapStatus(order.status),
    courier: order.courierName ?? "",
    trackingReference: order.trackingReference ?? "",
  };
}

async function authorizeStore(storeSlug: unknown) {
  if (typeof storeSlug !== "string" || !storeSlug) {
    return { response: NextResponse.json({ error: "Store slug is required." }, { status: 400 }) };
  }
  try {
    return { access: await requireStoreSlugAccess(storeSlug) };
  } catch (error) {
    if (error instanceof AuthError) {
      return { response: NextResponse.json({ error: error.message }, { status: error.status }) };
    }
    throw error;
  }
}

export async function GET(request: Request) {
  const storeSlug = new URL(request.url).searchParams.get("storeSlug");
  if (!storeSlug) return NextResponse.json({ error: "Store slug is required." }, { status: 400 });
  const result = await authorizeStore(storeSlug);
  if (result.response) return result.response;

  const db = getDb();
  const orders = await db.order.findMany({
    where: { storeId: result.access.storeId },
    orderBy: { createdAt: "desc" },
  });
  const records = orders.map((order) => toOrderRecord(order, storeSlug));
  const productIds = [...new Set(records.flatMap((order) => order.items.map((item) => item.productId)))];
  const products = productIds.length
    ? await db.product.findMany({
        where: { storeId: result.access.storeId, id: { in: productIds } },
        select: { id: true, imageUrl: true },
      })
    : [];
  const productImages = new Map(products.map((product) => [product.id, product.imageUrl]));
  const ordersWithImages = records.map((order) => ({
    ...order,
    items: order.items.map((item) => {
      const imageUrl = productImages.get(item.productId);
      return { ...item, ...(!item.imageUrl && imageUrl ? { imageUrl } : {}) };
    }),
  }));
  return NextResponse.json({ orders: ordersWithImages });
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch (error) {
    if (error instanceof SyntaxError) return NextResponse.json({ error: "Invalid request." }, { status: 400 });
    throw error;
  }
  if (!isRecord(body) || typeof body.storeSlug !== "string") {
    return NextResponse.json({ error: "Store slug is required." }, { status: 400 });
  }
  const items = parseItems(body.items);
  const customer = parseCustomer(body);
  if (!items) return NextResponse.json({ error: "Your cart is empty or contains invalid items." }, { status: 400 });
  if (!customer) return NextResponse.json({ error: "Check your name, 10-digit phone number, address, and payment method." }, { status: 400 });

  if (body.storeSlug === demoStore.slug) {
    let subtotal = 0;
    const orderItems: JsonOrderItem[] = [];
    for (const item of items) {
      const product = getProduct(item.productId);
      if (!product) return NextResponse.json({ error: "A selected product is no longer available." }, { status: 409 });
      if (item.qty > product.stock) return NextResponse.json({ error: `${product.name} does not have enough stock.` }, { status: 409 });
      if (product.variants?.length && !product.variants.includes(item.variant)) {
        return NextResponse.json({ error: `Choose a valid option for ${product.name}.` }, { status: 400 });
      }
      subtotal += product.price * item.qty;
      orderItems.push({
        productId: product.id,
        name: product.name,
        qty: item.qty,
        unitPrice: product.price,
        ...(product.imageUrl ? { imageUrl: product.imageUrl } : {}),
        ...(item.variant ? { variant: item.variant } : {}),
      });
    }
    const delivery = {
      valleyFee: demoStore.valleyFee,
      outsideValleyFee: demoStore.outsideValleyFee,
      freeShippingAbove: demoStore.freeShippingAbove,
      overrides: demoStore.overrides,
    };
    const fee = calculateDeliveryFee(subtotal, customer.zone, customer.locationKey, delivery);
    const order = createOrder({
      storeSlug: demoStore.slug,
      name: customer.name,
      phone: customer.phone,
      landmark: customer.landmark,
      zone: customer.zone,
      locationKey: customer.locationKey,
      items: orderItems,
      subtotal,
      deliveryFee: fee,
      total: subtotal + fee,
      paymentMethod: customer.paymentMethod,
      paymentStatus: customer.paymentMethod === "wallet" ? "unpaid" : "cod_due",
    });
    return NextResponse.json({
      orderId: order.id,
      subtotal,
      deliveryFee: fee,
      total: subtotal + fee,
      paymentStatus: order.paymentStatus,
    }, { status: 201 });
  }

  const db = getDb();
  const store = await db.store.findUnique({
    where: { slug: body.storeSlug },
    select: {
      id: true,
      isActive: true,
      valleyFeeNpr: true,
      outsideValleyDefaultNpr: true,
      freeShippingAboveNpr: true,
      deliveryOverrides: { select: { locationKey: true, feeNpr: true } },
    },
  });
  if (!store?.isActive) return NextResponse.json({ error: "Store not found." }, { status: 404 });

  try {
    const order = await db.$transaction(async (transaction) => {
      const products = await transaction.product.findMany({
        where: { id: { in: items.map((item) => item.productId) }, storeId: store.id, isActive: true },
      });
      if (products.length !== items.length) {
        throw new Error("A selected product is no longer available.");
      }

      let subtotal = 0;
      const orderItems: JsonOrderItem[] = [];
      for (const item of items) {
        const product = products.find((candidate) => candidate.id === item.productId);
        if (!product) throw new Error("A selected product is no longer available.");
        const productVariants = Array.isArray(product.variants)
          ? product.variants.filter((variant): variant is string => typeof variant === "string")
          : [];
        if (productVariants.length && !productVariants.includes(item.variant)) {
          throw new Error(`Choose a valid option for ${product.title}.`);
        }
        if (item.qty > product.stockCount) {
          throw new Error(`${product.title} does not have enough stock.`);
        }
        const changed = await transaction.product.updateMany({
          where: { id: product.id, storeId: store.id, isActive: true, stockCount: { gte: item.qty } },
          data: { stockCount: { decrement: item.qty } },
        });
        if (changed.count !== 1) throw new Error(`${product.title} just sold out. Please update your cart.`);
        subtotal += product.priceNpr * item.qty;
        orderItems.push({
          productId: product.id,
          name: product.title,
          qty: item.qty,
          unitPrice: product.priceNpr,
          ...(product.imageUrl ? { imageUrl: product.imageUrl } : {}),
          ...(item.variant ? { variant: item.variant } : {}),
        });
      }

      const delivery = {
        valleyFee: store.valleyFeeNpr,
        outsideValleyFee: store.outsideValleyDefaultNpr,
        freeShippingAbove: store.freeShippingAboveNpr,
        overrides: Object.fromEntries(store.deliveryOverrides.map((override) => [override.locationKey, override.feeNpr])),
      };
      const deliveryFee = calculateDeliveryFee(subtotal, customer.zone, customer.locationKey, delivery);
      return transaction.order.create({
        data: {
          storeId: store.id,
          customerName: customer.name,
          customerPhone: customer.phone,
          zone: customer.zone === "inside_valley" ? "INSIDE_VALLEY" : "OUTSIDE_VALLEY",
          locationKey: customer.locationKey || null,
          landmark: customer.landmark,
          paymentMethod: customer.paymentMethod === "cod" ? "COD" : "ONLINE_WALLET",
          paymentStatus: customer.paymentMethod === "cod" ? "COD_DUE" : "UNPAID",
          subtotalNpr: subtotal,
          deliveryFeeNpr: deliveryFee,
          totalNpr: subtotal + deliveryFee,
          items: orderItems,
        },
      });
    });
    return NextResponse.json({
      orderId: `HC-${order.id.slice(0, 8).toUpperCase()}`,
      subtotal: order.subtotalNpr,
      deliveryFee: order.deliveryFeeNpr,
      total: order.totalNpr,
      paymentStatus: order.paymentStatus === "UNPAID" ? "unpaid" : "cod_due",
    }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && (
      error.message.includes("no longer available") ||
      error.message.includes("not have enough stock") ||
      error.message.includes("sold out") ||
      error.message.startsWith("Choose a valid option")
    )) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    throw error;
  }
}

const nextStatus: Record<OrderStatus, OrderStatus | null> = {
  pending: "packed",
  packed: "dispatched",
  dispatched: "delivered",
  delivered: null,
};

const dbStatus: Record<OrderStatus, DbOrder["status"]> = {
  pending: "PENDING",
  packed: "PACKED",
  dispatched: "DISPATCHED",
  delivered: "DELIVERED",
};

export async function PATCH(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch (error) {
    if (error instanceof SyntaxError) return NextResponse.json({ error: "Invalid request." }, { status: 400 });
    throw error;
  }
  if (!isRecord(body) || typeof body.id !== "string") {
    return NextResponse.json({ error: "Order ID is required." }, { status: 400 });
  }
  if (typeof body.storeSlug !== "string") {
    return NextResponse.json({ error: "Store slug is required." }, { status: 400 });
  }
  if (body.status !== undefined && !isOrderStatus(body.status)) {
    return NextResponse.json({ error: "Invalid order status." }, { status: 400 });
  }
  if (body.paymentStatus !== undefined && body.paymentStatus !== "paid") {
    return NextResponse.json({ error: "Invalid payment status." }, { status: 400 });
  }
  if ((body.courier !== undefined && typeof body.courier !== "string") ||
      (body.trackingReference !== undefined && typeof body.trackingReference !== "string")) {
    return NextResponse.json({ error: "Courier details must be text." }, { status: 400 });
  }

  const orderId = body.id;
  const storeSlug = body.storeSlug;
  const result = await authorizeStore(body.storeSlug);
  if (result.response) return result.response;
  if (body.storeSlug === demoStore.slug) {
    const updated = updateOrder(orderId, storeSlug, {
      ...(body.status ? { status: body.status } : {}),
      ...(body.paymentStatus ? { paymentStatus: "paid" } : {}),
      ...(body.courier !== undefined ? { courier: body.courier } : {}),
      ...(body.trackingReference !== undefined ? { trackingReference: body.trackingReference } : {}),
    });
    if ("error" in updated) return NextResponse.json({ error: updated.error }, { status: updated.status });
    return NextResponse.json({ order: updated.order });
  }

  const { access } = result;
  const response = await getDb().$transaction(async (transaction) => {
    const order = await transaction.order.findFirst({ where: { id: orderId, storeId: access.storeId } });
    if (!order) return { error: "Order not found.", status: 404 };

    if (body.paymentStatus === "paid") {
      if (order.paymentMethod !== "ONLINE_WALLET" || order.paymentStatus !== "UNPAID") {
        return { error: "This order is not awaiting wallet payment.", status: 409 };
      }
      const changed = await transaction.order.updateMany({
        where: { id: order.id, storeId: access.storeId, paymentStatus: "UNPAID" },
        data: { paymentStatus: "PAID" },
      });
      if (!changed.count) return { error: "This order was updated by another user.", status: 409 };
    } else {
      const target = body.status as OrderStatus | undefined;
      if (!target || nextStatus[mapStatus(order.status)] !== target) {
        return { error: "Orders must move to the next fulfilment status.", status: 409 };
      }
      if (order.paymentMethod === "ONLINE_WALLET" && order.paymentStatus !== "PAID") {
        return { error: "Confirm wallet payment before packing this order.", status: 409 };
      }
      const changed = await transaction.order.updateMany({
        where: { id: order.id, storeId: access.storeId, status: order.status },
        data: {
          status: dbStatus[target],
          ...(target === "dispatched" ? {
            courierName: typeof body.courier === "string" ? body.courier.trim().slice(0, 100) : "",
            trackingReference: typeof body.trackingReference === "string" ? body.trackingReference.trim().slice(0, 100) : "",
          } : {}),
        },
      });
      if (!changed.count) return { error: "This order was updated by another user.", status: 409 };
    }

    const updatedOrder = await transaction.order.findUniqueOrThrow({ where: { id: order.id } });
    return { order: toOrderRecord(updatedOrder, storeSlug) };
  });
  if ("error" in response) {
    return NextResponse.json({ error: response.error }, { status: response.status });
  }
  return NextResponse.json(response);
}
