"use client";

import React from "react";
import { Heart, Home, Layers, MessageCircle, PackagePlus, ShoppingBag } from "lucide-react";
import { MERCHANT_PHONE_DISPLAY, MERCHANT_WHATSAPP } from "@/lib/uganda";
import { StoreViewMode } from "./CategoryStrip";

export interface MobileBottomNavProps {
  kindFilter: StoreViewMode;
  savedCount: number;
  cartCount: number;
  onSelectExplore: () => void;
  onSelectWallpapers: () => void;
  onSelectCustomBox: () => void;
  onToggleSaved: () => void;
  onOpenCart: () => void;
}

export function MobileBottomNav({
  kindFilter,
  savedCount,
  cartCount,
  onSelectExplore,
  onSelectWallpapers,
  onSelectCustomBox,
  onToggleSaved,
  onOpenCart,
}: MobileBottomNavProps) {
  return (
    <>
      {/* Responsive Floating WhatsApp Concierge */}
      <a
        href={`https://wa.me/${MERCHANT_WHATSAPP}?text=${encodeURIComponent(
          "Hello Wallpaper King and Kids Store, I need assistance choosing items or calculating wallpaper rolls."
        )}`}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`Chat on WhatsApp (${MERCHANT_PHONE_DISPLAY})`}
        className="fixed right-3 bottom-[70px] md:right-5 md:bottom-5 z-30 inline-flex h-11 w-11 md:h-auto md:w-auto items-center justify-center gap-2 rounded-full bg-[#04E061] hover:bg-[#03C755] md:px-4 md:py-3 text-xs font-bold text-[#000000] shadow-lg transition"
      >
        <MessageCircle className="h-5 w-5 md:h-4 md:w-4 shrink-0" />
        <span className="hidden md:inline">WhatsApp • {MERCHANT_PHONE_DISPLAY}</span>
      </a>

      {/* Sticky Avito Mobile 5-Tab Bottom Navigation Bar */}
      <nav
        aria-label="Mobile bottom navigation"
        className="md:hidden fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 h-14 border-t border-[#E5E5E5] bg-white/98 backdrop-blur-md"
      >
        <button
          type="button"
          onClick={onSelectExplore}
          aria-current={kindFilter === "all" ? "page" : undefined}
          className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold cursor-pointer ${
            kindFilter === "all" ? "text-[#006BB3]" : "text-[#595959]"
          }`}
        >
          <Home className="h-5 w-5" />
          <span>Explore</span>
        </button>

        <button
          type="button"
          onClick={onSelectWallpapers}
          aria-current={kindFilter === "wallpaper" ? "page" : undefined}
          className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold cursor-pointer ${
            kindFilter === "wallpaper" ? "text-[#006BB3]" : "text-[#595959]"
          }`}
        >
          <Layers className="h-5 w-5" />
          <span>Wallpapers</span>
        </button>

        <button
          type="button"
          onClick={onSelectCustomBox}
          aria-current={kindFilter === "custom_box" ? "page" : undefined}
          className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold cursor-pointer ${
            kindFilter === "custom_box" ? "text-[#006BB3]" : "text-[#595959]"
          }`}
        >
          <PackagePlus className="h-5 w-5" />
          <span>Custom Box</span>
        </button>

        <button
          type="button"
          onClick={onToggleSaved}
          aria-current={kindFilter === "saved" ? "page" : undefined}
          className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold cursor-pointer ${
            kindFilter === "saved" ? "text-[#C91E32]" : "text-[#595959]"
          }`}
        >
          <Heart
            className={`h-5 w-5 ${kindFilter === "saved" ? "fill-[#C91E32]" : ""}`}
          />
          <span>Saved ({savedCount})</span>
        </button>

        <button
          type="button"
          onClick={onOpenCart}
          aria-label={cartCount > 99 ? `Bag (${cartCount})` : undefined}
          className="flex flex-col items-center justify-center gap-0.5 text-[10px] font-extrabold text-[#292929] cursor-pointer"
        >
          <div className="relative">
            <ShoppingBag className="h-5 w-5 text-[#006BB3]" />
            {cartCount > 0 && (
              <span className="absolute -top-1 -right-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#FF4053] px-1 text-[9px] font-bold text-white tabular-nums">
                {cartCount > 99 ? "99+" : cartCount}
              </span>
            )}
          </div>
          <span>Bag</span>
        </button>
      </nav>
    </>
  );
}
