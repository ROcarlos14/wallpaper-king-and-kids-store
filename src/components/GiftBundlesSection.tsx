"use client";

import React from "react";
import { Check, Gift, MessageCircle } from "lucide-react";
import { DeliveryZone, GiftBundle } from "@/lib/types";
import { buildBundleWhatsAppUrl, formatUgx } from "@/lib/uganda";

interface Props {
  bundles: GiftBundle[];
  zone: DeliveryZone;
  onAddCuratedBundle: (bundle: GiftBundle) => void;
}

export function GiftBundlesSection({
  bundles,
  zone,
  onAddCuratedBundle,
}: Props) {
  if (bundles.length === 0) return null;

  return (
    <section id="bundles-section" aria-label="Curated gift bundles" className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#FFF0F2] px-2.5 py-0.5 text-[11px] font-bold text-[#C91E32]">
            <Gift className="h-3.5 w-3.5" /> Ready-Wrapped Value Sets
          </div>
          <h2 className="mt-1 text-[20px] sm:text-[24px] font-bold leading-tight text-[#000000]">
            Curated Gift &amp; Room Makeover Bundles
          </h2>
        </div>
        <p className="text-[13px] text-[#666666]">
          Pre-matched sets with instant bundle savings
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {bundles.map((b) => {
          const waUrl = buildBundleWhatsAppUrl({ bundle: b, zone });
          return (
            <div
              key={b.id}
              className="flex flex-col justify-between rounded-2xl border border-[#E5E5E5] bg-[#FFFFFF] p-4 hover:border-[#00AAFF]/60 transition-colors"
            >
              <div>
                <div className="relative mb-3 flex items-center gap-3 rounded-xl bg-[#F7F7F7] p-2.5">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={b.image}
                    alt={b.title}
                    className="h-18 w-18 shrink-0 rounded-xl object-cover bg-[#FFFFFF]"
                  />
                  <div className="min-w-0">
                    <span className="inline-block rounded-md bg-[#FF4053] px-2 py-0.5 text-[10px] font-bold text-white">
                      {b.badge}
                    </span>
                    <h3 className="mt-1 text-sm font-bold text-[#000000] leading-snug">
                      {b.title}
                    </h3>
                  </div>
                </div>

                <p className="text-xs text-[#595959] mb-2.5">{b.tagline}</p>
                <ul className="space-y-1.5 mb-3">
                  {b.itemSummary.map((line) => (
                    <li key={line} className="flex items-start gap-1.5 text-xs text-[#292929]">
                      <Check className="h-3.5 w-3.5 shrink-0 text-[#027A32] mt-0.5" />
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="pt-3 border-t border-[#EFEFEF] space-y-2.5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <span className="text-lg font-extrabold text-[#000000] tabular-nums">
                      {formatUgx(b.bundlePriceUgx)}
                    </span>
                    <span className="ml-1.5 text-xs text-[#757575] line-through tabular-nums">
                      {formatUgx(b.regularPriceUgx)}
                    </span>
                  </div>
                  <span className="rounded-md bg-[#EAFBF0] px-2 py-0.5 text-[11px] font-bold text-[#027A32] tabular-nums">
                    Save {formatUgx(b.savingsUgx)}
                  </span>
                </div>

                <div className="grid grid-cols-5 gap-2">
                  <button
                    type="button"
                    onClick={() => onAddCuratedBundle(b)}
                    className="col-span-3 min-w-0 rounded-xl bg-[#00AAFF] hover:bg-[#0099F7] py-2.5 px-2 text-xs font-bold text-white transition-colors cursor-pointer"
                  >
                    Add Bundle
                  </button>
                  <a
                    href={waUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="col-span-2 min-w-0 inline-flex items-center justify-center gap-1 rounded-xl bg-[#F2F1F0] hover:bg-[#EAFBF0] py-2.5 px-2 text-xs font-bold text-[#292929] hover:text-[#027A32] transition-colors cursor-pointer"
                  >
                    <MessageCircle className="h-3.5 w-3.5 shrink-0 text-[#027A32]" /> WhatsApp
                  </a>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
