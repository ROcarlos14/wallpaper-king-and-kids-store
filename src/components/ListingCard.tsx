"use client";

import React, { useState } from "react";
import {
  Heart,
  ImageOff,
  MoreHorizontal,
  ShoppingBag,
  Star,
  Truck,
} from "lucide-react";
import { Product } from "@/lib/types";
import { formatUgx } from "@/lib/uganda";

export interface ListingCardProps {
  product: Product;
  isSaved: boolean;
  lowDataMode: boolean;
  onToggleSave: (id: string) => void;
  onOpenDetail: (product: Product) => void;
  onQuickAdd: (product: Product) => void;
}

export function ListingCard({
  product,
  isSaved,
  lowDataMode,
  onToggleSave,
  onOpenDetail,
  onQuickAdd,
}: ListingCardProps) {
  const [activeImgIdx, setActiveImgIdx] = useState(0);
  const hasMultipleImages = product.images.length > 1;

  const discountPct =
    product.compareAtUgx && product.compareAtUgx > product.priceUgx
      ? Math.round(
          ((product.compareAtUgx - product.priceUgx) / product.compareAtUgx) * 100
        )
      : null;

  const isUpcountryHint = product.locationTag.toLowerCase().includes("upcountry");
  const isKampalaHint =
    product.locationTag.toLowerCase().includes("kampala") ||
    product.badges.some((b) => /kampala|boda|cod/i.test(b));

  const deliveryLabel = isUpcountryHint
    ? "Upcountry Bus"
    : isKampalaHint
      ? "Kampala Delivery"
      : "Verified";

  const handleMouseMove = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (!hasMultipleImages) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = (e.clientX - rect.left) / rect.width;
    const nextIdx = Math.min(
      product.images.length - 1,
      Math.max(0, Math.floor(ratio * product.images.length))
    );
    if (nextIdx !== activeImgIdx) {
      setActiveImgIdx(nextIdx);
    }
  };

  return (
    <article className="group relative flex flex-col gap-2 min-w-0">
      {/* Aspect 4:3 Rounded-XL Media Container */}
      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-[12px] bg-[#F2F1F0]">
        <button
          type="button"
          onClick={() => onOpenDetail(product)}
          onMouseMove={handleMouseMove}
          onMouseLeave={() => {
            if (hasMultipleImages && activeImgIdx !== 0) setActiveImgIdx(0);
          }}
          aria-label={`View ${product.title}`}
          className="block h-full w-full cursor-pointer text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00AAFF]"
        >
          {product.images.length > 0 ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={product.images[activeImgIdx] ?? product.images[0]}
              alt={product.title}
              loading="lazy"
              decoding="async"
              className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-[#F2F1F0] text-[#595959]">
              <ImageOff className="h-7 w-7" aria-hidden="true" />
              <span className="text-[12px] font-normal">No photo</span>
            </div>
          )}
        </button>

        {/* Subtle Top-Left Delivery Icon Badge */}
        {(isKampalaHint || isUpcountryHint) && (
          <span
            title={deliveryLabel}
            aria-label={deliveryLabel}
            className="pointer-events-none absolute top-2 left-2 z-10 flex h-6 w-6 items-center justify-center rounded-md bg-[#292929]/75 text-white"
          >
            <Truck className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
        )}

        {/* Segmented Photo Indicator Bars + Mobile Tap Cycler */}
        {hasMultipleImages && (
          <>
            <div className="pointer-events-none absolute inset-x-2.5 bottom-2 z-10 flex gap-1">
              {product.images.map((imgSrc, idx) => (
                <span
                  key={`${product.id}-seg-${imgSrc}-${idx}`}
                  className={`h-[3px] flex-1 rounded-full transition-colors duration-150 ${
                    idx === activeImgIdx ? "bg-white shadow-2xs" : "bg-white/45"
                  }`}
                />
              ))}
            </div>
            <button
              type="button"
              aria-label={`Next photo for ${product.title} (${activeImgIdx + 1} of ${product.images.length})`}
              onClick={(e) => {
                e.stopPropagation();
                setActiveImgIdx((idx) => (idx + 1) % product.images.length);
              }}
              className="sm:hidden absolute bottom-3.5 left-2 z-20 rounded-md bg-black/60 px-1.5 py-0.5 text-[10px] font-semibold text-white cursor-pointer"
            >
              {activeImgIdx + 1}/{product.images.length}
            </button>
          </>
        )}

        {/* Subtle Quick-Add Circular Icon Trigger */}
        <button
          type="button"
          aria-label={`Quick add ${product.title} to bag`}
          onClick={(e) => {
            e.stopPropagation();
            onQuickAdd(product);
          }}
          className="absolute right-2 bottom-3.5 z-20 flex h-9 w-9 items-center justify-center rounded-full bg-white/94 text-[#292929] shadow-sm transition-all duration-200 hover:bg-[#00AAFF] hover:text-white active:scale-90 sm:opacity-0 sm:translate-y-1 sm:group-hover:opacity-100 sm:group-hover:translate-y-0 sm:focus-visible:opacity-100 cursor-pointer"
        >
          <ShoppingBag className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Avito Typography Hierarchy: Regular Title + Heart/••• -> Bold UGX Price -> 13px Muted Metadata */}
      <div className="flex flex-col gap-0.5 px-0.5 min-w-0">
        {/* 1. Regular-Weight Avito Title on Left + Heart & ••• Stacked on Right */}
        <div className="flex items-start justify-between gap-2 min-w-0">
          <h3 onClick={() => onOpenDetail(product)} className="min-w-0 flex-1 cursor-pointer">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpenDetail(product);
              }}
              className="text-left line-clamp-2 text-[14px] sm:text-[15px] leading-[19px] font-normal text-[#000000] group-hover:text-[#009CF0] hover:text-[#009CF0] transition-colors cursor-pointer"
            >
              {product.title}
            </button>
          </h3>

          <div className="flex flex-col items-center gap-0.5 shrink-0 -mt-0.5">
            <button
              type="button"
              aria-pressed={isSaved}
              aria-label={isSaved ? "Remove from saved" : "Save item"}
              onClick={(e) => {
                e.stopPropagation();
                onToggleSave(product.id);
              }}
              className="flex h-6 w-6 items-center justify-center rounded-full text-[#000000] hover:text-[#009CF0] active:scale-125 transition-all duration-150 cursor-pointer"
            >
              <Heart
                className={`h-[17px] w-[17px] transition-colors ${
                  isSaved ? "fill-[#FF4053] text-[#FF4053]" : "text-[#000000]"
                }`}
              />
            </button>
            <button
              type="button"
              aria-label={`More details for ${product.title}`}
              onClick={(e) => {
                e.stopPropagation();
                onOpenDetail(product);
              }}
              className="flex h-4 w-6 items-center justify-center rounded text-[#757575] hover:text-[#000000] transition-colors cursor-pointer"
            >
              <MoreHorizontal className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* 2. Bold Avito Price */}
        <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 pt-0.5">
          <span className="text-[16px] sm:text-[17px] leading-[21px] font-bold text-[#000000] tabular-nums">
            {formatUgx(product.priceUgx)}
          </span>
          <span className="text-[12px] font-normal text-[#757575]">
            /{product.unitLabel}
          </span>
          {product.compareAtUgx && product.compareAtUgx > product.priceUgx && (
            <span className="text-[12px] text-[#757575] line-through tabular-nums">
              {formatUgx(product.compareAtUgx)}
            </span>
          )}
          {discountPct !== null && discountPct > 0 && (
            <span className="text-[11px] font-semibold text-[#C91E32] tabular-nums">
              −{discountPct}%
            </span>
          )}
        </div>

        {/* 3. 13px Muted Metadata */}
        <div className="space-y-0.5 text-[12px] sm:text-[13px] leading-[17px] font-normal text-[#757575] min-w-0">
          <div className="flex items-center justify-between gap-1.5">
            <span className="truncate">
              {product.wallpaperSpecs
                ? `${product.wallpaperSpecs.rollWidthM}×${product.wallpaperSpecs.rollLengthM}m • ${product.wallpaperSpecs.washability}`
                : product.badges[0] || product.subtitle}
            </span>
            <span className="inline-flex shrink-0 items-center gap-0.5 font-medium text-[#292929] tabular-nums text-[12px]">
              <Star className="h-3 w-3 fill-[#FFB800] text-[#FFB800]" />
              {product.rating}
            </span>
          </div>
          <div className="flex items-center justify-between gap-1.5 truncate">
            <span className="truncate">{product.locationTag}</span>
          </div>
        </div>
      </div>
    </article>
  );
}
