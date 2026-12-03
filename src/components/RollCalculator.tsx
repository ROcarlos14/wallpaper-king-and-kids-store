"use client";

import React, { useMemo, useState } from "react";
import { Calculator, CheckCircle2, MessageCircle, ShoppingBag } from "lucide-react";
import { calculateWallpaperRolls, LengthUnit } from "@/lib/roll-calculator";
import { DeliveryZone, Product } from "@/lib/types";
import { buildProductWhatsAppUrl, formatUgx } from "@/lib/uganda";

interface Props {
  product: Product;
  allWallpapers?: Product[];
  onSelectWallpaper?: (p: Product) => void;
  zone: DeliveryZone;
  onAddCalculatedRolls: (product: Product, rolls: number, calcSummary: string) => void;
}

export function RollCalculator({
  product,
  allWallpapers,
  onSelectWallpaper,
  zone,
  onAddCalculatedRolls,
}: Props) {
  const [unit, setUnit] = useState<LengthUnit>("m");
  const [wallWidth, setWallWidth] = useState<string>("3.5");
  const [wallHeight, setWallHeight] = useState<string>("2.7");
  const [wallCount, setWallCount] = useState<number>(1);
  const [doorsCount, setDoorsCount] = useState<number>(0);
  const [windowsCount, setWindowsCount] = useState<number>(0);
  const [wastagePercent, setWastagePercent] = useState<10 | 15>(10);
  const [justAdded, setJustAdded] = useState(false);

  const specs = product.wallpaperSpecs || {
    rollWidthM: 0.53,
    rollLengthM: 10,
    patternRepeatCm: 53,
    application: "paste-the-wall" as const,
    washability: "Washable" as const,
    finish: "Standard Non-Woven",
    roomPalette: [],
  };

  const handleUnitSwitch = (next: LengthUnit) => {
    if (next === unit) return;
    const w = parseFloat(wallWidth) || 3.5;
    const h = parseFloat(wallHeight) || 2.7;
    if (next === "ft") {
      setWallWidth((w / 0.3048).toFixed(1));
      setWallHeight((h / 0.3048).toFixed(1));
    } else {
      setWallWidth((w * 0.3048).toFixed(1));
      setWallHeight((h * 0.3048).toFixed(1));
    }
    setUnit(next);
  };

  const result = useMemo(
    () =>
      calculateWallpaperRolls({
        wallWidth: parseFloat(wallWidth) || 0,
        wallHeight: parseFloat(wallHeight) || 0,
        wallCount,
        unit,
        doorsCount,
        windowsCount,
        wastagePercent,
        specs,
        pricePerRollUgx: product.priceUgx,
      }),
    [wallWidth, wallHeight, wallCount, unit, doorsCount, windowsCount, wastagePercent, specs, product.priceUgx]
  );

  const whatsAppUrl = buildProductWhatsAppUrl({
    product,
    quantity: result.rollsRecommended,
    zone,
    extraNote: result.summaryText,
  });

  return (
    <div className="rounded-2xl border border-[#00AAFF]/30 bg-[#EAF7FF] p-4 space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#00AAFF] text-white">
            <Calculator className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <h4 className="text-sm font-bold text-[#000000]">
              Built-in Wallpaper Roll Calculator
            </h4>
            <p className="text-[11px] text-[#595959] tabular-nums">
              Roll size: {specs.rollWidthM}m × {specs.rollLengthM}m ({result.rollCoverageM2} m²) • Repeat{" "}
              {specs.patternRepeatCm}cm
            </p>
          </div>
        </div>

        {/* Unit Switcher (Meters vs Feet) */}
        <div className="inline-flex rounded-xl bg-[#FFFFFF] p-0.5 border border-[#E5E5E5]">
          <button
            type="button"
            aria-pressed={unit === "m"}
            onClick={() => handleUnitSwitch("m")}
            className={`rounded-lg px-2.5 py-1 text-xs font-bold transition cursor-pointer ${
              unit === "m" ? "bg-[#292929] text-white" : "text-[#595959] hover:text-[#000000]"
            }`}
          >
            Meters (m)
          </button>
          <button
            type="button"
            aria-pressed={unit === "ft"}
            onClick={() => handleUnitSwitch("ft")}
            className={`rounded-lg px-2.5 py-1 text-xs font-bold transition cursor-pointer ${
              unit === "ft" ? "bg-[#292929] text-white" : "text-[#595959] hover:text-[#000000]"
            }`}
          >
            Feet (ft)
          </button>
        </div>
      </div>

      {/* Optional Wallpaper Selector when opened in Standalone Calculator Modal */}
      {allWallpapers && allWallpapers.length > 0 && onSelectWallpaper && (
        <div>
          <label className="block text-[11px] font-semibold text-[#595959] mb-1">
            Selected Wallpaper Roll
          </label>
          <select
            value={product.id}
            onChange={(e) => {
              const found = allWallpapers.find((w) => w.id === e.target.value);
              if (found) onSelectWallpaper(found);
            }}
            className="w-full rounded-xl border border-[#E5E5E5] bg-[#FFFFFF] px-3 py-2 text-xs font-semibold text-[#000000] tabular-nums focus:border-[#00AAFF] focus:outline-none cursor-pointer"
          >
            {allWallpapers.map((wp) => (
              <option key={wp.id} value={wp.id}>
                {wp.title} — {formatUgx(wp.priceUgx)} / {wp.unitLabel}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Wall Dimensions Grid */}
      <div className="grid grid-cols-3 gap-2 sm:gap-2.5">
        <div className="min-w-0">
          <label className="block text-[11px] font-semibold text-[#292929] mb-1 truncate">
            Wall Width ({unit})
          </label>
          <input
            type="number"
            step="0.1"
            min="0.5"
            value={wallWidth}
            onChange={(e) => setWallWidth(e.target.value)}
            className="w-full min-w-0 rounded-xl border border-[#E5E5E5] bg-[#FFFFFF] px-2.5 sm:px-3 py-2 text-sm font-bold text-[#000000] tabular-nums focus:border-[#00AAFF] focus:outline-none"
          />
        </div>
        <div className="min-w-0">
          <label className="block text-[11px] font-semibold text-[#292929] mb-1 truncate">
            Wall Height ({unit})
          </label>
          <input
            type="number"
            step="0.1"
            min="0.5"
            value={wallHeight}
            onChange={(e) => setWallHeight(e.target.value)}
            className="w-full min-w-0 rounded-xl border border-[#E5E5E5] bg-[#FFFFFF] px-2.5 sm:px-3 py-2 text-sm font-bold text-[#000000] tabular-nums focus:border-[#00AAFF] focus:outline-none"
          />
        </div>
        <div className="min-w-0">
          <label className="block text-[11px] font-semibold text-[#292929] mb-1 truncate">
            No. of Walls
          </label>
          <select
            value={wallCount}
            onChange={(e) => setWallCount(Number(e.target.value))}
            className="w-full min-w-0 rounded-xl border border-[#E5E5E5] bg-[#FFFFFF] px-2 sm:px-2.5 py-2 text-sm font-bold text-[#000000] tabular-nums focus:border-[#00AAFF] focus:outline-none cursor-pointer"
          >
            {[1, 2, 3, 4].map((n) => (
              <option key={n} value={n}>
                {n} {n === 1 ? "Wall (Feature)" : "Walls"}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Openings & Wastage Row */}
      <div className="grid grid-cols-3 gap-2 sm:gap-2.5">
        <div className="min-w-0">
          <label className="block text-[11px] font-medium text-[#595959] mb-1 truncate">
            Doors (-1.9m²)
          </label>
          <select
            value={doorsCount}
            onChange={(e) => setDoorsCount(Number(e.target.value))}
            className="w-full min-w-0 rounded-xl border border-[#E5E5E5] bg-[#FFFFFF] px-2 sm:px-2.5 py-1.5 text-xs font-semibold text-[#000000] tabular-nums focus:border-[#00AAFF] focus:outline-none cursor-pointer"
          >
            {[0, 1, 2, 3].map((d) => (
              <option key={d} value={d}>
                {d} {d === 1 ? "Door" : "Doors"}
              </option>
            ))}
          </select>
        </div>
        <div className="min-w-0">
          <label className="block text-[11px] font-medium text-[#595959] mb-1 truncate">
            Windows (-1.4m²)
          </label>
          <select
            value={windowsCount}
            onChange={(e) => setWindowsCount(Number(e.target.value))}
            className="w-full min-w-0 rounded-xl border border-[#E5E5E5] bg-[#FFFFFF] px-2 sm:px-2.5 py-1.5 text-xs font-semibold text-[#000000] tabular-nums focus:border-[#00AAFF] focus:outline-none cursor-pointer"
          >
            {[0, 1, 2, 3, 4].map((w) => (
              <option key={w} value={w}>
                {w} {w === 1 ? "Window" : "Windows"}
              </option>
            ))}
          </select>
        </div>
        <div className="min-w-0">
          <label className="block text-[11px] font-medium text-[#595959] mb-1 truncate">
            Trim Buffer
          </label>
          <select
            value={wastagePercent}
            onChange={(e) => setWastagePercent(Number(e.target.value) as 10 | 15)}
            className="w-full min-w-0 rounded-xl border border-[#E5E5E5] bg-[#FFFFFF] px-2 sm:px-2.5 py-1.5 text-xs font-semibold text-[#000000] tabular-nums focus:border-[#00AAFF] focus:outline-none cursor-pointer"
          >
            <option value={10}>+10% Standard</option>
            <option value={15}>+15% Complex Wall</option>
          </select>
        </div>
      </div>

      {/* Live Result Card */}
      <div className="rounded-xl bg-[#FFFFFF] p-3.5 border border-[#E5E5E5] space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="text-[11px] uppercase tracking-wider font-bold text-[#006BB3]">
              Recommended Order
            </span>
            <div className="text-xl font-extrabold text-[#000000] tabular-nums">
              {result.rollsRecommended} {product.unitLabel}
              {result.rollsRecommended > 1 ? "s" : ""}
            </div>
          </div>
          <div className="text-right">
            <span className="text-[11px] text-[#666666]">Estimated Roll Total</span>
            <div className="text-lg font-extrabold text-[#000000] tabular-nums">
              {formatUgx(result.totalWallpaperCostUgx)}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-[#EFEFEF] pt-2 text-[11px] text-[#595959] tabular-nums">
          <span>
            Net Wall Area: <strong className="text-[#000000]">{result.netWallAreaM2} m²</strong>
          </span>
          <span>
            Vertical Strips: <strong className="text-[#000000]">{result.stripsNeeded} drops</strong>
          </span>
          {result.gluePacketsNeeded > 0 ? (
            <span>
              Paste Advice:{" "}
              <strong className="text-[#000000]">{result.gluePacketsNeeded} pkt</strong> (
              {formatUgx(result.glueCostUgx)})
            </span>
          ) : (
            <span className="text-[#027A32] font-semibold">
              ✓ Self-Adhesive (No Glue Needed)
            </span>
          )}
        </div>
      </div>

      {/* Action Buttons */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => {
            onAddCalculatedRolls(product, result.rollsRecommended, result.summaryText);
            setJustAdded(true);
            setTimeout(() => setJustAdded(false), 1800);
          }}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#00AAFF] hover:bg-[#0099F7] px-4 py-2.5 text-xs font-bold text-white transition cursor-pointer tabular-nums"
        >
          {justAdded ? (
            <>
              <CheckCircle2 className="h-4 w-4" /> Added {result.rollsRecommended} Rolls!
            </>
          ) : (
            <>
              <ShoppingBag className="h-4 w-4" /> Add {result.rollsRecommended}{" "}
              {product.unitLabel}
              {result.rollsRecommended > 1 ? "s" : ""} to Cart
            </>
          )}
        </button>

        <a
          href={whatsAppUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#04E061] hover:bg-[#03C755] px-4 py-2.5 text-xs font-bold text-[#000000] transition cursor-pointer tabular-nums"
        >
          <MessageCircle className="h-4 w-4" /> WhatsApp {result.rollsRecommended} Rolls
        </a>
      </div>
    </div>
  );
}
