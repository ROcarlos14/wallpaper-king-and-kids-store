"use client";

import React from "react";
import {
  Baby,
  Calculator,
  Heart,
  Layers,
  LayoutGrid,
  PackagePlus,
  PaintRoller,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import { CategoryRecord, CategorySlug, ProductKind } from "@/lib/types";

export type StoreViewMode = "all" | ProductKind | "saved" | "custom_box";

export interface CategoryStripProps {
  categories: CategoryRecord[];
  categoryFilter: "all" | CategorySlug;
  onCategoryChange: (category: "all" | CategorySlug) => void;
  kindFilter: StoreViewMode;
  onKindChange: (kind: StoreViewMode) => void;
  sortBy: "featured" | "price_asc" | "price_desc" | "rating";
  onSortChange: (sort: "featured" | "price_asc" | "price_desc" | "rating") => void;
  lowDataMode: boolean;
  resultCount: number;
  totalCount: number;
  accessoryCount: number;
  wallpaperCount: number;
  onResetFilters: () => void;
  onOpenRollCalc?: () => void;
}

// Staggered flex weights echoing Avito.ru's organic 2-row brickwork rubricator
const ROW_WEIGHTS = [
  [1.06, 1.18, 1.16, 1.14, 0.94],
  [0.92, 1.16, 1.18, 1.06, 1.16],
];

export function CategoryStrip({
  categories,
  categoryFilter,
  onCategoryChange,
  kindFilter,
  onKindChange,
  sortBy,
  onSortChange,
  lowDataMode,
  resultCount,
  totalCount,
  accessoryCount,
  wallpaperCount,
  onResetFilters,
  onOpenRollCalc,
}: CategoryStripProps) {
  const categoryKindMap = React.useMemo(() => {
    const map: Record<string, ProductKind> = {};
    for (const c of categories) {
      map[c.slug] = c.kind;
    }
    return map;
  }, [categories]);

  const hasActiveFilters =
    categoryFilter !== "all" ||
    kindFilter !== "all" ||
    resultCount < totalCount;

  // Every single tile uses its own unique blended cutout image (/images/tiles/tile-*.webp)
  const tiles: {
    key: string;
    label: string;
    thumbUrl: string;
    cat?: CategoryRecord;
    fallbackIcon: React.ComponentType<{ className?: string }>;
  }[] = [
    {
      key: "all",
      label: "All Items",
      thumbUrl: "/images/tiles/tile-all.webp?v=2",
      fallbackIcon: LayoutGrid,
    },
    ...categories.map((cat) => ({
      key: cat.slug,
      label: cat.shortLabel || cat.name,
      thumbUrl: cat.thumbUrl,
      cat,
      fallbackIcon: cat.kind === "wallpaper" ? PaintRoller : Baby,
    })),
  ];

  const renderTile = (
    tile: (typeof tiles)[number],
    flexGrow?: number
  ) => {
    const Icon = tile.fallbackIcon || Sparkles;
    const isPressed =
      tile.key === "all"
        ? categoryFilter === "all" && kindFilter === "all"
        : categoryFilter === tile.key;
    const isHighlighted = tile.key !== "all" && categoryFilter === tile.key;
    const isPreBlendedCutout = tile.thumbUrl.startsWith("/images/tiles/");

    return (
      <button
        key={tile.key}
        type="button"
        aria-pressed={isPressed}
        style={flexGrow ? { flex: `${flexGrow} 1 0%` } : undefined}
        onClick={() => {
          if (tile.key === "all") {
            onCategoryChange("all");
            onKindChange("all");
          } else {
            onCategoryChange(tile.key);
            const expectedKind = tile.cat?.kind || categoryKindMap[tile.key];
            if (
              kindFilter === "saved" ||
              kindFilter === "custom_box" ||
              (kindFilter !== "all" && expectedKind && kindFilter !== expectedKind)
            ) {
              onKindChange("all");
            }
          }
        }}
        className={`group relative h-[88px] sm:h-[94px] overflow-hidden rounded-[16px] px-3.5 py-3 text-left transition-all duration-250 ease-out hover:-translate-y-[2px] hover:shadow-[0_6px_16px_rgba(0,0,0,0.06)] active:scale-[0.99] cursor-pointer ${
          isHighlighted
            ? "bg-[#EAF7FF] ring-2 ring-[#00AAFF]"
            : "bg-[#F2F1F0] hover:bg-[#EAE8E6]"
        }`}
      >
        <span
          className={`relative z-10 block max-w-[54%] text-[13px] sm:text-[14px] font-medium leading-[18px] tracking-[-0.01em] transition-colors ${
            isHighlighted ? "text-[#006BB3]" : "text-[#000000] group-hover:text-[#009CF0]"
          }`}
        >
          {tile.label}
        </span>

        {!lowDataMode && tile.thumbUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={tile.thumbUrl}
            alt=""
            aria-hidden="true"
            decoding="async"
            className={`pointer-events-none absolute right-0 bottom-0 h-[92%] w-[58%] object-contain object-right-bottom transition-transform duration-300 ease-out group-hover:scale-[1.06] ${
              isPreBlendedCutout ? "" : "avito-tile-raw-blend object-cover"
            }`}
          />
        ) : (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute right-2.5 bottom-2.5 flex h-9 w-9 items-center justify-center rounded-xl bg-white/90 text-[#006BB3]"
          >
            <Icon className="h-4 w-4" />
          </span>
        )}
      </button>
    );
  };

  // Split into Avito's brick-staggered rows of 5 on lg+ screens
  const desktopRows: (typeof tiles)[] = [];
  for (let i = 0; i < tiles.length; i += 5) {
    desktopRows.push(tiles.slice(i, i + 5));
  }

  return (
    <section aria-label="Categories and filters" className="space-y-3.5">
      {/* Mobile / Tablet 2-Row Horizontal Scroll & Tablet Grid */}
      <div className="lg:hidden grid grid-rows-2 grid-flow-col auto-cols-[162px] sm:auto-cols-auto gap-2 overflow-x-auto no-scrollbar pb-1 sm:grid-rows-none sm:grid-flow-row sm:grid-cols-3 sm:gap-2.5 sm:overflow-visible sm:pb-0">
        {tiles.map((tile) => renderTile(tile))}
      </div>

      {/* Desktop Staggered Avito Brickwork Rubricator (exact reference proportions) */}
      <div className="hidden lg:flex lg:flex-col gap-2.5">
        {desktopRows.map((rowTiles, rIdx) => {
          const weights = ROW_WEIGHTS[rIdx % ROW_WEIGHTS.length];
          return (
            <div key={`row-${rIdx}`} className="flex items-stretch gap-2.5">
              {rowTiles.map((tile, cIdx) =>
                renderTile(tile, weights[cIdx] ?? 1)
              )}
            </div>
          );
        })}
      </div>

      {/* Primary Section Tabs (Single-line swipeable on mobile, wrapped on desktop) + Sort */}
      <div className="flex flex-col md:flex-row md:flex-wrap md:items-center md:justify-between gap-2.5 pt-0.5">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <div
            role="tablist"
            aria-label="Storefront sections"
            className="flex w-full md:w-auto overflow-x-auto no-scrollbar rounded-xl bg-[#F2F1F0] p-1 gap-0.5"
          >
            {(
              [
                { id: "all", label: `All (${totalCount})` },
                { id: "accessory", label: `Baby, Bikes & Gear (${accessoryCount})` },
                { id: "wallpaper", label: `Wallpapers & Turf (${wallpaperCount})` },
                { id: "custom_box", label: "Custom Box (−15%)" },
              ] as const
            ).map((tab) => {
              const active = kindFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    onKindChange(tab.id);
                    if (tab.id === "custom_box") {
                      onCategoryChange("all");
                    } else if (
                      tab.id !== "all" &&
                      categoryFilter !== "all" &&
                      categoryKindMap[categoryFilter] &&
                      categoryKindMap[categoryFilter] !== tab.id
                    ) {
                      onCategoryChange("all");
                    }
                  }}
                  className={`inline-flex shrink-0 whitespace-nowrap items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12.5px] sm:text-[13px] font-medium transition-all duration-200 cursor-pointer ${
                    active
                      ? "bg-white text-[#000000] shadow-2xs"
                      : "text-[#595959] hover:text-[#000000]"
                  }`}
                >
                  {tab.id === "custom_box" && (
                    <PackagePlus className="h-3.5 w-3.5 text-[#006BB3]" />
                  )}
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {kindFilter === "saved" && (
            <button
              type="button"
              onClick={() => onKindChange("all")}
              className="inline-flex items-center gap-1 rounded-full bg-[#FFF0F2] px-2.5 py-1 text-xs font-medium text-[#C91E32] hover:bg-[#FFE0E4] cursor-pointer"
            >
              <Heart className="h-3 w-3 fill-[#C91E32]" />
              Saved ×
            </button>
          )}

          {categoryFilter !== "all" && (
            <button
              type="button"
              onClick={() => onCategoryChange("all")}
              className="inline-flex items-center gap-1 rounded-full bg-[#EAF7FF] px-2.5 py-1 text-xs font-medium text-[#006BB3] hover:bg-[#D8F0FF] cursor-pointer"
            >
              <Layers className="h-3 w-3" />
              {categories.find((c) => c.slug === categoryFilter)?.shortLabel || categoryFilter} ×
            </button>
          )}

          {onOpenRollCalc && (
            <button
              type="button"
              onClick={onOpenRollCalc}
              className="hidden md:inline-flex items-center gap-1.5 rounded-xl bg-[#EAF7FF] hover:bg-[#00AAFF]/15 px-3 py-1.5 text-[13px] font-medium text-[#006BB3] transition cursor-pointer"
            >
              <Calculator className="h-3.5 w-3.5" />
              <span>Roll Calculator</span>
            </button>
          )}
        </div>

        {kindFilter !== "custom_box" && (
          <div className="flex w-full md:w-auto items-center justify-between md:justify-end gap-2.5">
            <div className="flex items-center gap-2">
              <span className="text-[12.5px] sm:text-[13px] font-normal text-[#757575] tabular-nums">
                {resultCount} of {totalCount} items
              </span>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={onResetFilters}
                  className="text-[12.5px] sm:text-[13px] font-medium text-[#009CF0] hover:text-[#006BB3] cursor-pointer"
                >
                  Reset
                </button>
              )}
            </div>

            <div className="inline-flex items-center gap-1.5 rounded-xl bg-[#F2F1F0] px-2.5 py-1.5">
              <SlidersHorizontal className="h-3.5 w-3.5 text-[#595959]" />
              <select
                aria-label="Sort listings"
                value={sortBy}
                onChange={(e) => onSortChange(e.target.value as typeof sortBy)}
                className="bg-transparent text-[12.5px] sm:text-[13px] font-medium text-[#000000] focus:outline-none cursor-pointer"
              >
                <option value="featured">Recommended</option>
                <option value="price_asc">Lowest UGX Price</option>
                <option value="price_desc">Highest UGX Price</option>
                <option value="rating">Top Rated</option>
              </select>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
