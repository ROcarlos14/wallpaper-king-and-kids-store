"use client";

import React, { useEffect, useState } from "react";
import {
  Check,
  CheckCircle2,
  Heart,
  Link2,
  MapPin,
  MessageCircle,
  ShieldCheck,
  ShoppingBag,
  Star,
  Truck,
  X,
} from "lucide-react";
import { DeliveryZone, Product } from "@/lib/types";
import {
  buildProductShareUrl,
  buildProductWhatsAppUrl,
  computeDeliveryFee,
  formatUgx,
  MERCHANT_PHONE_DISPLAY,
} from "@/lib/uganda";
import { BrandEmblem } from "./AvitoLogo";
import { RollCalculator } from "./RollCalculator";
import { WallpaperZoomPreview } from "./WallpaperZoomPreview";

interface Props {
  product: Product | null;
  zone: DeliveryZone;
  isSaved: boolean;
  onToggleSave: (id: string) => void;
  onClose: () => void;
  onAddToCart: (product: Product, qty: number, metaNote?: string) => void;
}

export function ProductDetailModal({
  product,
  zone,
  isSaved,
  onToggleSave,
  onClose,
  onAddToCart,
}: Props) {
  const [qty, setQty] = useState(1);
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    if (!product) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [product, onClose]);

  if (!product) return null;

  const { feeUgx } = computeDeliveryFee(zone, product.priceUgx * qty);
  const whatsAppUrl = buildProductWhatsAppUrl({
    product,
    quantity: qty,
    zone,
  });

  const savingsPercent =
    product.compareAtUgx && product.compareAtUgx > product.priceUgx
      ? Math.round(((product.compareAtUgx - product.priceUgx) / product.compareAtUgx) * 100)
      : null;

  const handleCopyItemLink = async () => {
    try {
      const shareUrl = buildProductShareUrl(product);
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="animate-avito-backdrop fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="product-detail-modal-title"
        className="animate-avito-modal relative max-h-[94vh] w-full max-w-5xl overflow-y-auto rounded-t-2xl sm:rounded-2xl border border-[#E5E5E5] bg-[#FFFFFF] shadow-2xl"
      >
        {/* Sticky Avito Top Bar */}
        <div className="sticky top-0 z-20 flex items-center justify-between gap-2 border-b border-[#EFEFEF] bg-[#FFFFFF]/98 px-3.5 sm:px-6 py-2.5 backdrop-blur-xs">
          <div className="flex items-center gap-2 min-w-0 text-[13px] text-[#757575]">
            <span className="hidden sm:inline font-normal text-[#595959] capitalize truncate">
              {product.category.replace(/-/g, " ")}
            </span>
            <span className="hidden sm:inline" aria-hidden="true">•</span>
            <span className="rounded-md bg-[#F2F1F0] px-2 py-0.5 text-xs font-semibold text-[#000000] tabular-nums shrink-0">
              {product.sku}
            </span>
            {product.images.length > 1 && (
              <span className="text-xs text-[#757575] tabular-nums">
                • {product.images.length} photos
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopyItemLink}
              className="inline-flex h-8 sm:h-9 items-center gap-1.5 rounded-xl border border-[#E5E5E5] bg-[#FFFFFF] px-2.5 sm:px-3 text-xs font-medium text-[#292929] hover:bg-[#F2F1F0] active:scale-[0.98] transition cursor-pointer"
            >
              {copiedLink ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#027A32]" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Link2 className="h-3.5 w-3.5 text-[#006BB3]" />
                  <span className="hidden sm:inline">Share Link</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => onToggleSave(product.id)}
              aria-pressed={isSaved}
              aria-label={isSaved ? "Remove listing from saved" : "Save listing"}
              className={`inline-flex h-8 sm:h-9 items-center gap-1.5 rounded-xl border px-2.5 sm:px-3 text-xs font-medium active:scale-[0.98] transition cursor-pointer ${
                isSaved
                  ? "border-[#FFCBD0] bg-[#FFF0F2] text-[#C91E32]"
                  : "border-[#E5E5E5] bg-[#FFFFFF] text-[#000000] hover:bg-[#F2F1F0]"
              }`}
            >
              <Heart className={`h-4 w-4 ${isSaved ? "fill-[#FF4053] text-[#FF4053]" : ""}`} />
              <span className="hidden sm:inline">{isSaved ? "Saved" : "Save"}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close product modal"
              className="flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-full bg-[#F2F1F0] text-[#292929] hover:bg-[#E5E5E5] active:scale-95 transition cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Two-Column Avito Item Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 lg:grid-rows-[auto_1fr] lg:items-start gap-4 sm:gap-6 lg:gap-8 p-3.5 sm:p-6">
          {/* Left Column Row 1: Photo Carousel & Zoom (Strictly This Product Only) */}
          <div className="order-1 lg:order-none lg:col-span-7 lg:col-start-1 lg:row-start-1 min-w-0 space-y-2.5">
            <WallpaperZoomPreview
              key={product.id}
              images={product.images}
              title={product.title}
              wallpaperSpecs={product.wallpaperSpecs}
            />

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#F7F7F7] border border-[#EFEFEF] px-3 py-2 text-xs text-[#595959]">
              <span className="inline-flex items-center gap-1.5 font-medium text-[#292929]">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#027A32]" />
                Quality Checked • Ready for Immediate Dispatch
              </span>
              <span className="font-semibold text-[#027A32] tabular-nums">
                In Stock ({product.stockQty} {product.unitLabel}s)
              </span>
            </div>
          </div>

          {/* Right Column: Sticky Avito Price, CTAs, Seller & Buyer Protection */}
          <div className="order-2 lg:order-none lg:col-span-5 lg:col-start-8 lg:row-start-1 lg:row-span-2 lg:sticky lg:top-[65px] lg:self-start min-w-0 space-y-3.5 sm:space-y-4">
            <div>
              <div className="flex flex-wrap items-baseline gap-2">
                <span className="text-[24px] sm:text-[30px] leading-tight font-bold text-[#000000] tabular-nums">
                  {formatUgx(product.priceUgx)}
                </span>
                <span className="text-xs sm:text-sm font-normal text-[#757575]">
                  / {product.unitLabel}
                </span>
                {Boolean(product.compareAtUgx && product.compareAtUgx > product.priceUgx) && (
                  <span className="text-xs sm:text-sm text-[#757575] line-through tabular-nums">
                    {formatUgx(product.compareAtUgx!)}
                  </span>
                )}
                {savingsPercent !== null && savingsPercent > 0 && (
                  <span className="rounded-md bg-[#FFF0F2] px-1.5 py-0.5 text-[11px] sm:text-xs font-bold text-[#C91E32] tabular-nums">
                    −{savingsPercent}%
                  </span>
                )}
              </div>

              <h2
                id="product-detail-modal-title"
                className="mt-1.5 text-[18px] sm:text-[22px] font-bold text-[#000000] leading-[24px] sm:leading-[28px] tracking-[-0.015em]"
              >
                {product.title}
              </h2>
              <p className="mt-1 text-[13px] text-[#595959]">{product.subtitle}</p>

              <div className="mt-2 flex flex-wrap items-center gap-3 text-[13px]">
                <span className="inline-flex items-center gap-1 font-medium text-[#000000] tabular-nums">
                  <Star className="h-3.5 w-3.5 fill-[#FFB800] text-[#FFB800]" />
                  {product.rating} ({product.reviewCount} reviews)
                </span>
                <span className="inline-flex items-center gap-1 text-[#757575]">
                  <MapPin className="h-3.5 w-3.5 text-[#006BB3]" />
                  {product.locationTag}
                </span>
              </div>
            </div>

            {/* Primary Action Box */}
            <div className="rounded-2xl border border-[#E5E5E5] bg-[#FFFFFF] p-3.5 sm:p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] font-medium text-[#595959]">
                  Quantity ({product.unitLabel}s)
                </span>
                <div className="inline-flex items-center rounded-xl border border-[#E5E5E5] bg-[#FFFFFF]">
                  <button
                    type="button"
                    aria-label="Decrease quantity"
                    onClick={() => setQty((q) => Math.max(1, q - 1))}
                    className="min-h-[32px] min-w-[32px] sm:min-h-[34px] sm:min-w-[34px] px-2.5 py-1 text-sm font-bold text-[#000000] hover:bg-[#F2F1F0] rounded-l-xl transition cursor-pointer"
                  >
                    −
                  </button>
                  <span className="px-3 text-sm font-bold text-[#000000] tabular-nums">
                    {qty}
                  </span>
                  <button
                    type="button"
                    aria-label="Increase quantity"
                    onClick={() => setQty((q) => q + 1)}
                    className="min-h-[32px] min-w-[32px] sm:min-h-[34px] sm:min-w-[34px] px-2.5 py-1 text-sm font-bold text-[#000000] hover:bg-[#F2F1F0] rounded-r-xl transition cursor-pointer"
                  >
                    +
                  </button>
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onAddToCart(product, qty);
                    onClose();
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#00AAFF] hover:bg-[#0099F7] active:scale-[0.99] px-4 py-3 text-[15px] font-semibold text-white transition cursor-pointer tabular-nums"
                >
                  <ShoppingBag className="h-4 w-4 shrink-0" />
                  Add to Bag • {formatUgx(product.priceUgx * qty)}
                </button>

                <a
                  href={whatsAppUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#04E061] hover:bg-[#03C755] active:scale-[0.99] px-4 py-3 text-[15px] font-semibold text-[#000000] transition cursor-pointer"
                >
                  <MessageCircle className="h-4 w-4 shrink-0" />
                  Order on WhatsApp ({MERCHANT_PHONE_DISPLAY})
                </a>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EFEFEF] pt-2 text-xs text-[#757575]">
                <span className="inline-flex items-center gap-1">
                  <Truck className="h-3.5 w-3.5 text-[#006BB3] shrink-0" />
                  {zone.name}:{" "}
                  <strong className="text-[#000000] tabular-nums">
                    {feeUgx === 0 ? "FREE" : formatUgx(feeUgx)}
                  </strong>{" "}
                  ({zone.etaLabel})
                </span>
                <span>MTN MoMo • Airtel • {zone.codAllowed ? "COD" : "Card"}</span>
              </div>
            </div>

            {/* Verified Store Card */}
            <div className="rounded-2xl border border-[#E5E5E5] bg-[#F7F7F7] p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <BrandEmblem size={38} />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-[13px] font-semibold text-[#000000]">
                        Wallpaper King &amp; Kids Store
                      </span>
                      <span className="rounded bg-[#EAFBF0] px-1.5 py-0.5 text-[10px] font-bold text-[#027A32]">
                        Verified
                      </span>
                    </div>
                    <p className="truncate text-xs text-[#757575]">
                      French Plaza, Kampala • {MERCHANT_PHONE_DISPLAY}
                    </p>
                  </div>
                </div>
                <span className="inline-flex shrink-0 items-center gap-0.5 text-xs font-bold text-[#000000] tabular-nums">
                  <Star className="h-3.5 w-3.5 fill-[#FFB800] text-[#FFB800]" />
                  4.9
                </span>
              </div>

              <div className="border-t border-[#E5E5E5] pt-2.5 space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#027A32]">
                  <ShieldCheck className="h-4 w-4 text-[#027A32] shrink-0" />
                  Buyer Assurance Guarantee
                </div>
                <div className="grid grid-cols-1 gap-1 text-xs text-[#292929]">
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#027A32] shrink-0" />
                    Inspect your order upon rider arrival in Kampala
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#027A32] shrink-0" />
                    Instant MTN MoMo, Airtel Money, Card &amp; COD options
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#027A32] shrink-0" />
                    Same-day waybill photo sent for upcountry bus parcels
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Left Column Row 2: Specifications, Description & Roll Calculator */}
          <div className="order-3 lg:order-none lg:col-span-7 lg:col-start-1 lg:row-start-2 min-w-0 space-y-6">
            <div className="space-y-3 border-t border-[#EFEFEF] pt-4">
              <h3 className="text-[18px] font-bold text-[#000000]">Specifications</h3>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-8">
                <div className="flex items-baseline justify-between gap-2 border-b border-[#EFEFEF] py-2">
                  <dt className="text-[13px] text-[#757575] shrink-0">Item ID / SKU</dt>
                  <dd className="text-[13px] font-medium text-[#000000] text-right tabular-nums">
                    {product.sku}
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-2 border-b border-[#EFEFEF] py-2">
                  <dt className="text-[13px] text-[#757575] shrink-0">Category</dt>
                  <dd className="text-[13px] font-medium text-[#000000] text-right capitalize">
                    {product.category.replace(/-/g, " ")}
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-2 border-b border-[#EFEFEF] py-2">
                  <dt className="text-[13px] text-[#757575] shrink-0">Selling Unit</dt>
                  <dd className="text-[13px] font-medium text-[#000000] text-right capitalize">
                    Per {product.unitLabel}
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-2 border-b border-[#EFEFEF] py-2">
                  <dt className="text-[13px] text-[#757575] shrink-0">Availability</dt>
                  <dd className="text-[13px] font-medium text-[#027A32] text-right tabular-nums">
                    {product.stockQty} in stock
                  </dd>
                </div>
                {product.wallpaperSpecs && (
                  <>
                    <div className="flex items-baseline justify-between gap-2 border-b border-[#EFEFEF] py-2">
                      <dt className="text-[13px] text-[#757575] shrink-0">Dimensions</dt>
                      <dd className="text-[13px] font-medium text-[#000000] text-right tabular-nums">
                        {product.wallpaperSpecs.rollWidthM}m × {product.wallpaperSpecs.rollLengthM}m
                      </dd>
                    </div>
                    <div className="flex items-baseline justify-between gap-2 border-b border-[#EFEFEF] py-2">
                      <dt className="text-[13px] text-[#757575] shrink-0">Pattern Repeat</dt>
                      <dd className="text-[13px] font-medium text-[#000000] text-right tabular-nums">
                        {product.wallpaperSpecs.patternRepeatCm === 0
                          ? "0 cm (Free Match)"
                          : `${product.wallpaperSpecs.patternRepeatCm} cm`}
                      </dd>
                    </div>
                    <div className="flex items-baseline justify-between gap-2 border-b border-[#EFEFEF] sm:border-b-0 py-2">
                      <dt className="text-[13px] text-[#757575] shrink-0">Application</dt>
                      <dd className="text-[13px] font-medium text-[#000000] text-right capitalize">
                        {product.wallpaperSpecs.application.replace(/-/g, " ")}
                      </dd>
                    </div>
                    <div className="flex items-baseline justify-between gap-2 py-2">
                      <dt className="text-[13px] text-[#757575] shrink-0">Finish</dt>
                      <dd className="text-[13px] font-medium text-[#000000] text-right">
                        {product.wallpaperSpecs.washability} • {product.wallpaperSpecs.finish}
                      </dd>
                    </div>
                  </>
                )}
              </dl>
            </div>

            <div className="space-y-2 border-t border-[#EFEFEF] pt-4">
              <h3 className="text-[18px] font-bold text-[#000000]">Description</h3>
              <p className="text-[14px] text-[#292929] leading-[21px]">{product.description}</p>
            </div>

            {product.kind === "wallpaper" && (
              <RollCalculator
                product={product}
                zone={zone}
                onAddCalculatedRolls={(prod, rolls, summary) => {
                  onAddToCart(prod, rolls, summary);
                  onClose();
                }}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
