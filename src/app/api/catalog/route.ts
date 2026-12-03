import { NextRequest, NextResponse } from "next/server";
import { listCatalogData } from "@/lib/db";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const kind = searchParams.get("kind");
  const category = searchParams.get("category");
  const age = searchParams.get("age");
  const q = searchParams.get("q")?.trim().toLowerCase();

  const { categories, products, bundles, zones, engine } = await listCatalogData();

  const filtered = products.filter((p) => {
    if (kind && kind !== "all" && p.kind !== kind) return false;
    if (category && category !== "all" && p.category !== category) return false;
    if (age && age !== "all" && !p.ageGroups.includes(age as never)) return false;
    if (q) {
      const hay = `${p.title} ${p.subtitle} ${p.description} ${p.sku} ${p.badges.join(" ")}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  return NextResponse.json({
    categories,
    products: filtered,
    bundles,
    zones,
    engine,
    totalCount: filtered.length,
  });
}
