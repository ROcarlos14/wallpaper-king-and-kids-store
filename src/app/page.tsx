import React from "react";
import type { Metadata } from "next";
import { MarketplaceClient } from "@/components/MarketplaceClient";
import { listCatalogData } from "@/lib/db";
import { formatUgx, MERCHANT_PHONE_DISPLAY } from "@/lib/uganda";
import { getCurrentUserFromCookies } from "@/lib/user-auth";

export const dynamic = "force-dynamic";

interface PageProps {
  searchParams: Promise<{ item?: string; tab?: string }>;
}

export async function generateMetadata({ searchParams }: PageProps): Promise<Metadata> {
  const params = await searchParams;
  const itemKey = params?.item?.trim();
  if (!itemKey) {
    return {
      title: "Wallpaper King and Kids Store — Wallpapers, Bikes & Baby Essentials",
      description:
        "Shop 3D interior wallpapers, peel-and-stick panels, artificial turf, kids' bicycles, 100% cotton baby clothing, and nursery gear at French Plaza, Kampala. Fast Kampala delivery & upcountry dispatch.",
    };
  }

  const { products } = await listCatalogData();
  const matched = products.find(
    (p) => p.slug === itemKey || p.id === itemKey || p.sku.toLowerCase() === itemKey.toLowerCase()
  );

  if (!matched) {
    return {
      title: "Wallpaper King and Kids Store — Official Online Store",
    };
  }

  const title = `${matched.title} — ${formatUgx(matched.priceUgx)} | Wallpaper King and Kids Store`;
  const description = `${matched.subtitle} • SKU: ${matched.sku} • Order online or via WhatsApp ${MERCHANT_PHONE_DISPLAY}.`;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      images: matched.images[0] ? [{ url: matched.images[0] }] : undefined,
    },
  };
}

export default async function HomePage({ searchParams }: PageProps) {
  const [params, { categories, products, bundles, zones }, currentUser] = await Promise.all([
    searchParams,
    listCatalogData(),
    getCurrentUserFromCookies(),
  ]);

  return (
    <MarketplaceClient
      initialCategories={categories}
      initialProducts={products}
      initialBundles={bundles}
      initialZones={zones}
      initialUser={currentUser}
      initialOpenItemKey={params?.item?.trim() || null}
      initialTab={params?.tab?.trim() || null}
    />
  );
}
