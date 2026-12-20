import { NextResponse } from "next/server";
import { AuthError, requireAdmin } from "@/lib/auth";
import { getDb } from "@/lib/db";

export async function GET(request: Request) {
  try {
    await requireAdmin();
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    throw error;
  }

  const query = new URL(request.url).searchParams.get("q")?.trim() ?? "";
  if (query.length > 100) {
    return NextResponse.json({ error: "Search text is too long." }, { status: 400 });
  }

  const orders = await getDb().order.findMany({
    where: query ? {
      OR: [
        { customerName: { contains: query, mode: "insensitive" } },
        { customerPhone: { contains: query } },
        { landmark: { contains: query, mode: "insensitive" } },
      ],
    } : undefined,
    select: {
      customerName: true,
      customerPhone: true,
      landmark: true,
      locationKey: true,
      zone: true,
      totalNpr: true,
      createdAt: true,
      store: { select: { name: true, slug: true } },
    },
    distinct: ["customerPhone"],
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  return NextResponse.json({
    customers: orders.map((order) => ({
      name: order.customerName,
      phone: order.customerPhone,
      landmark: order.landmark,
      location: order.locationKey ?? (order.zone === "INSIDE_VALLEY" ? "Inside Valley" : "Outside Valley"),
      lastOrderTotal: order.totalNpr,
      lastOrderAt: order.createdAt.toISOString(),
      storeName: order.store.name,
      storeSlug: order.store.slug,
    })),
  });
}
