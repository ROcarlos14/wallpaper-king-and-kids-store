import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { isRequestAdminAuthorized } from "@/lib/admin-auth";
import { createCategoryRecord, listCatalogData } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  if (!isRequestAdminAuthorized(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { categories } = await listCatalogData({ includeInactiveCategories: true });
  return NextResponse.json({ categories });
}

export async function POST(req: NextRequest) {
  if (!isRequestAdminAuthorized(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const body = await req.json();
    if (!body?.name?.trim()) {
      return NextResponse.json({ error: "Category name is required" }, { status: 400 });
    }
    const created = await createCategoryRecord({
      name: body.name,
      shortLabel: body.shortLabel,
      slug: body.slug,
      subtitle: body.subtitle,
      kind: body.kind === "wallpaper" ? "wallpaper" : "accessory",
      thumbUrl: body.thumbUrl,
      sortOrder: body.sortOrder !== undefined ? Number(body.sortOrder) : undefined,
      isActive: body.isActive !== undefined ? Boolean(body.isActive) : true,
    });
    revalidatePath("/");
    return NextResponse.json({ category: created }, { status: 201 });
  } catch (err) {
    console.error("Create category error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create category" },
      { status: 500 }
    );
  }
}
