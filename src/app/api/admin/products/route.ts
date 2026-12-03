import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { isRequestAdminAuthorized } from "@/lib/admin-auth";
import { createProductRecord, listCatalogData } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  if (!isRequestAdminAuthorized(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const data = await listCatalogData({ includeInactiveCategories: true });
    return NextResponse.json(data);
  } catch (err) {
    console.error("List admin products error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load products" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  if (!isRequestAdminAuthorized(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const body = await req.json();
    if (!body?.title?.trim()) {
      return NextResponse.json({ error: "Product title is required" }, { status: 400 });
    }
    if (!body?.category?.trim()) {
      return NextResponse.json({ error: "Product category is required" }, { status: 400 });
    }
    if (!Array.isArray(body?.images) || body.images.length === 0) {
      return NextResponse.json(
        { error: "Please attach at least one product image" },
        { status: 400 }
      );
    }

    const created = await createProductRecord({
      title: body.title,
      subtitle: body.subtitle,
      description: body.description,
      sku: body.sku,
      kind: body.kind === "wallpaper" ? "wallpaper" : "accessory",
      category: body.category,
      ageGroups: body.ageGroups,
      priceUgx: Number(body.priceUgx || 0),
      compareAtUgx: body.compareAtUgx ? Number(body.compareAtUgx) : null,
      unitLabel: body.unitLabel,
      stockQty: body.stockQty !== undefined ? Number(body.stockQty) : 20,
      locationTag: body.locationTag,
      badges: body.badges,
      images: body.images,
      wallpaperSpecs: body.wallpaperSpecs || null,
      isFeatured: Boolean(body.isFeatured),
    });

    revalidatePath("/");
    revalidatePath("/admin");
    return NextResponse.json({ product: created }, { status: 201 });
  } catch (err) {
    console.error("Create product error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create product" },
      { status: 500 }
    );
  }
}
