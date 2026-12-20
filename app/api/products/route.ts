import { NextResponse } from "next/server";
import { AuthError, requireStoreSlugAccess } from "@/lib/auth";
import { getDb } from "@/lib/db";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseProduct(input: Record<string, unknown>) {
  const title = typeof input.title === "string" ? input.title.trim() : "";
  const priceNpr = input.priceNpr;
  const stockCount = input.stockCount;
  const variants = input.variants ?? [];
  const imageUrl = typeof input.imageUrl === "string" ? input.imageUrl.trim() : "";

  if (
    !title || title.length > 120 ||
    typeof priceNpr !== "number" || !Number.isSafeInteger(priceNpr) || priceNpr < 1 || priceNpr > 10000000 ||
    typeof stockCount !== "number" || !Number.isSafeInteger(stockCount) || stockCount < 0 || stockCount > 1000000 ||
    !Array.isArray(variants) || variants.length > 30 ||
    !variants.every((variant) => typeof variant === "string" && variant.trim().length > 0 && variant.length <= 60) ||
    imageUrl.length > 2000 || (imageUrl && !/^https?:\/\//i.test(imageUrl))
  ) {
    return null;
  }

  return {
    title,
    priceNpr,
    stockCount,
    variants: variants.map((variant) => variant.trim()),
    imageUrl: imageUrl || null,
    ...(typeof input.isActive === "boolean" ? { isActive: input.isActive } : {}),
  };
}

async function getStoreAccess(storeSlug: unknown) {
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
  const result = await getStoreAccess(storeSlug);
  if (result.response) return result.response;

  const products = await getDb().product.findMany({
    where: { storeId: result.access.storeId },
    orderBy: { createdAt: "desc" },
  });
  return NextResponse.json({ products });
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json({ error: "Invalid request." }, { status: 400 });
    }
    throw error;
  }
  if (!isRecord(body)) return NextResponse.json({ error: "Invalid request." }, { status: 400 });

  const result = await getStoreAccess(body.storeSlug);
  if (result.response) return result.response;
  const product = parseProduct(body);
  if (!product) return NextResponse.json({ error: "Check the product name, price, stock, variants, and image URL." }, { status: 400 });

  const created = await getDb().product.create({
    data: { ...product, storeId: result.access.storeId },
  });
  return NextResponse.json({ product: created }, { status: 201 });
}

export async function PATCH(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json({ error: "Invalid request." }, { status: 400 });
    }
    throw error;
  }
  if (!isRecord(body) || typeof body.productId !== "string") {
    return NextResponse.json({ error: "Product ID is required." }, { status: 400 });
  }

  const result = await getStoreAccess(body.storeSlug);
  if (result.response) return result.response;
  const product = parseProduct(body);
  if (!product) return NextResponse.json({ error: "Check the product name, price, stock, variants, and image URL." }, { status: 400 });

  const updated = await getDb().product.updateMany({
    where: { id: body.productId, storeId: result.access.storeId },
    data: product,
  });
  if (!updated.count) return NextResponse.json({ error: "Product not found." }, { status: 404 });

  const saved = await getDb().product.findUnique({ where: { id: body.productId } });
  return NextResponse.json({ product: saved });
}
