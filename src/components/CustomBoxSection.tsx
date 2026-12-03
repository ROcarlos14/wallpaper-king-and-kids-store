"use client";

import React, { useMemo, useState } from "react";
import { Check, MessageCircle, PackagePlus, Plus, Sparkles, X } from "lucide-react";
import { CategoryRecord, DeliveryZone, Product } from "@/lib/types";
import { buildCustomBoxWhatsAppUrl, formatUgx } from "@/lib/uganda";

interface Props {
  products: Product[];
  categories: CategoryRecord[];
  zone: DeliveryZone;
  onAddCustomBundle: (selected: Product[], giftNote: string) => void;
}

export function CustomBoxSection({
  products,
  categories,
  zone,
  onAddCustomBundle,
}: Props) {
  const accessoryCategories = useMemo(
    () => categories.filter((c) => c.kind === "accessory"),
    [categories]
  );

  const [boxCatFilter, setBoxCatFilter] = useState<string>("all");
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    products.slice(0, 3).map((p) => p.id)
  );
  const [giftNote, setGiftNote] = useState("");
  const [addedCustom, setAddedCustom] = useState(false);

  const visiblePool = useMemo(() => {
    const list =
      boxCatFilter === "all"
        ? products
        : products.filter((p) => p.category === boxCatFilter);
    return list.slice(0, 18);
  }, [products, boxCatFilter]);

  const toggleItem = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const selectedProducts = useMemo(
    () => products.filter((p) => selectedIds.includes(p.id)),
    [products, selectedIds]
  );

  const rawTotal = selectedProducts.reduce((sum, p) => sum + p.priceUgx, 0);
  const qualifiesDiscount = selectedProducts.length >= 3;
  const discountUgx = qualifiesDiscount ? Math.round(rawTotal * 0.15) : 0;
  const finalBoxUgx = rawTotal - discountUgx;

  const customBoxWhatsAppUrl = buildCustomBoxWhatsAppUrl({
    products: selectedProducts,
    zone,
    discountUgx,
    finalBoxUgx,
    giftNote: giftNote.trim() || undefined,
  });

  return (
    <section
      id="custom-box-section"
      aria-label="Custom Gift Box Builder"
      className="rounded-2xl border border-[#E5E5E5] bg-[#FFFFFF] p-4 sm:p-6 space-y-5 shadow-2xs"
    >
      {/* Section Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#EFEFEF] pb-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#EAF7FF] px-3 py-1 text-[11px] font-bold text-[#006BB3]">
            <PackagePlus className="h-3.5 w-3.5" />
            Custom Gift Box Builder • Save 15% on 3+ Items
          </div>
          <h2 className="text-[20px] sm:text-[24px] font-bold leading-tight text-[#000000]">
            Build Your Own Custom Baby &amp; Kids Gift Box
          </h2>
          <p className="text-xs sm:text-[13px] text-[#595959]">
            Select any 3 or more items across clothing, swaddles, bath sets, or baby gear to unlock
            15% off plus complimentary gift packaging.
          </p>
        </div>

        <div
          className={`rounded-xl px-3.5 py-2 text-xs font-bold tabular-nums ${
            qualifiesDiscount
              ? "bg-[#EAFBF0] border border-[#027A32]/20 text-[#027A32]"
              : "bg-[#F7F7F7] border border-[#E5E5E5] text-[#292929]"
          }`}
        >
          {qualifiesDiscount ? (
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5" />
              15% Discount Active (−{formatUgx(discountUgx)})
            </span>
          ) : (
            <span>
              Add {Math.max(0, 3 - selectedProducts.length)} more item
              {3 - selectedProducts.length === 1 ? "" : "s"} to unlock 15% off
            </span>
          )}
        </div>
      </div>

      {/* Category Filter Pills Inside Builder */}
      {accessoryCategories.length > 1 && (
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          <button
            type="button"
            onClick={() => setBoxCatFilter("all")}
            className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
              boxCatFilter === "all"
                ? "bg-[#292929] text-white"
                : "bg-[#F2F1F0] text-[#292929] hover:bg-[#EAE8E6]"
            }`}
          >
            All Eligible Items ({products.length})
          </button>
          {accessoryCategories.map((cat) => (
            <button
              key={cat.slug}
              type="button"
              onClick={() => setBoxCatFilter(cat.slug)}
              className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                boxCatFilter === cat.slug
                  ? "bg-[#292929] text-white"
                  : "bg-[#F2F1F0] text-[#292929] hover:bg-[#EAE8E6]"
              }`}
            >
              {cat.shortLabel}
            </button>
          ))}
        </div>
      )}

      {/* Selectable Product Cards Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
        {visiblePool.map((item) => {
          const active = selectedIds.includes(item.id);
          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={active}
              onClick={() => toggleItem(item.id)}
              className={`group relative flex flex-col rounded-xl p-2 text-left transition cursor-pointer border ${
                active
                  ? "border-[#00AAFF] bg-[#F4FAFF] ring-1 ring-[#00AAFF]"
                  : "border-[#E5E5E5] bg-[#FFFFFF] hover:border-[#00AAFF]/60"
              }`}
            >
              <div className="relative aspect-square w-full overflow-hidden rounded-lg bg-[#F2F1F0] mb-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={item.images[0]}
                  alt={item.title}
                  loading="lazy"
                  className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                />
                <span
                  className={`absolute top-1.5 right-1.5 flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold shadow-xs ${
                    active
                      ? "bg-[#00AAFF] text-white"
                      : "bg-[#FFFFFF] border border-[#E5E5E5] text-[#292929]"
                  }`}
                >
                  {active ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                </span>
              </div>
              <span className="text-xs font-extrabold text-[#000000] tabular-nums">
                {formatUgx(item.priceUgx)}
              </span>
              <span className="line-clamp-2 text-[11px] font-medium text-[#292929] leading-tight mt-0.5">
                {item.title}
              </span>
            </button>
          );
        })}
      </div>

      {/* Selected Box Tray + Gift Note + Checkout / WhatsApp Actions */}
      <div className="rounded-2xl border border-[#E5E5E5] bg-[#F7F7F7] p-4 space-y-3.5">
        {selectedProducts.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-[#292929]">Your Box:</span>
            {selectedProducts.map((sp) => (
              <span
                key={sp.id}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E5E5] bg-white pl-1.5 pr-2.5 py-1 text-[11px] font-medium text-[#292929]"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={sp.images[0]}
                  alt=""
                  className="h-4 w-4 rounded-full object-cover"
                />
                <span className="max-w-[140px] truncate">{sp.title}</span>
                <button
                  type="button"
                  onClick={() => toggleItem(sp.id)}
                  aria-label={`Remove ${sp.title} from custom box`}
                  className="text-[#757575] hover:text-[#C91E32] cursor-pointer"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
        )}

        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
          <input
            type="text"
            value={giftNote}
            onChange={(e) => setGiftNote(e.target.value)}
            aria-label="Optional complimentary gift card message"
            placeholder="Optional complimentary gift card message (e.g. 'Welcome Baby Joshua!')"
            className="flex-1 min-w-0 rounded-xl border border-[#E5E5E5] bg-[#FFFFFF] px-3.5 py-2.5 text-xs text-[#292929] placeholder:text-[#757575] focus:border-[#00AAFF] focus:outline-none"
          />

          <div className="flex flex-wrap items-center justify-between lg:justify-end gap-3">
            <div className="text-left lg:text-right">
              <div className="text-[11px] font-medium text-[#595959] tabular-nums">
                {selectedProducts.length} item{selectedProducts.length === 1 ? "" : "s"} in box
              </div>
              <div className="flex items-baseline gap-1.5 text-lg font-extrabold text-[#000000] tabular-nums">
                <span>{formatUgx(finalBoxUgx)}</span>
                {discountUgx > 0 && (
                  <span className="text-xs font-normal text-[#757575] line-through">
                    {formatUgx(rawTotal)}
                  </span>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={selectedProducts.length === 0}
                onClick={() => {
                  onAddCustomBundle(selectedProducts, giftNote);
                  setAddedCustom(true);
                  setTimeout(() => setAddedCustom(false), 1800);
                }}
                className="rounded-xl bg-[#00AAFF] hover:bg-[#0099F7] disabled:opacity-40 disabled:cursor-not-allowed px-4 py-2.5 text-xs font-bold text-white transition-colors cursor-pointer"
              >
                {addedCustom
                  ? "Added to Bag"
                  : qualifiesDiscount
                    ? "Add Box to Bag (−15%)"
                    : "Add Selected Items"}
              </button>

              {selectedProducts.length > 0 && (
                <a
                  href={customBoxWhatsAppUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#04E061] hover:bg-[#03C755] px-3.5 py-2.5 text-xs font-bold text-[#000000] transition-colors"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  WhatsApp Box
                </a>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
