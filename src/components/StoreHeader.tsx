"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Briefcase,
  Calculator,
  ChevronDown,
  Gift,
  Heart,
  MapPin,
  Navigation,
  Package,
  Search,
  Settings,
  ShoppingCart,
  User,
  X,
} from "lucide-react";
import { CategoryRecord, CategorySlug, DeliveryZone, UserAccount } from "@/lib/types";
import { AvitoLogo } from "./AvitoLogo";
import { StoreViewMode } from "./CategoryStrip";

export interface StoreHeaderProps {
  categories: CategoryRecord[];
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onSearchSubmit: () => void;
  categoryFilter: "all" | CategorySlug;
  onCategoryChange: (c: "all" | CategorySlug) => void;
  kindFilter: StoreViewMode;
  onKindChange: (k: StoreViewMode) => void;
  activeZone: DeliveryZone;
  onOpenZoneModal: () => void;
  savedCount: number;
  cartCount: number;
  currentUser: UserAccount | null;
  onOpenAuth: () => void;
  onOpenAccount: () => void;
  onOpenCart: () => void;
  onOpenTracker: () => void;
  onOpenRollCalc: () => void;
  onOpenCustomBox: () => void;
  onScrollToBundles: () => void;
  onSelectSavedTab: () => void;
  onResetAll?: () => void;
}

export function StoreHeader({
  searchQuery,
  onSearchChange,
  onSearchSubmit,
  onCategoryChange,
  kindFilter,
  onKindChange,
  activeZone,
  onOpenZoneModal,
  savedCount,
  cartCount,
  currentUser,
  onOpenAuth,
  onOpenAccount,
  onOpenCart,
  onOpenTracker,
  onOpenRollCalc,
  onOpenCustomBox,
  onScrollToBundles,
  onSelectSavedTab,
  onResetAll,
}: StoreHeaderProps) {
  const [bundlesMenuOpen, setBundlesMenuOpen] = useState(false);
  const headerRef = useRef<HTMLElement>(null);
  const bundlesBtnRef = useRef<HTMLButtonElement>(null);

  const closeAllMenus = () => {
    setBundlesMenuOpen(false);
  };

  useEffect(() => {
    if (!bundlesMenuOpen) return;

    const handlePointerDown = (e: MouseEvent) => {
      if (headerRef.current && !headerRef.current.contains(e.target as Node)) {
        closeAllMenus();
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setBundlesMenuOpen(false);
        requestAnimationFrame(() => {
          bundlesBtnRef.current?.focus({ preventScroll: true });
        });
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [bundlesMenuOpen]);

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    closeAllMenus();
    onSearchSubmit();
  };

  const handleLogoReset = () => {
    closeAllMenus();
    if (onResetAll) {
      onResetAll();
    } else {
      onCategoryChange("all");
      onKindChange("all");
      onSearchChange("");
    }
  };

  const zoneName = activeZone?.name ?? "French Plaza & Kampala Central";
  const mobileZoneLabel = zoneName
    .split("&")[0]
    .replace(/\s*\([^)]*\)\s*/g, "")
    .trim();

  return (
    <header
      ref={headerRef}
      onBlur={(e) => {
        const nextTarget = e.relatedTarget as Node | null;
        if (nextTarget && !e.currentTarget.contains(nextTarget)) {
          closeAllMenus();
        }
      }}
      className={`sticky top-0 ${
        bundlesMenuOpen ? "z-50" : "z-30"
      } bg-white/95 backdrop-blur-md`}
    >
      {/* 1. Desktop Top Utility Strip */}
      <div className="hidden md:block border-b border-[#F1F5F9] bg-white text-[13px] leading-none">
        <div className="mx-auto flex h-9 max-w-[1312px] items-center justify-between px-4">
          <nav aria-label="Store quick links" className="flex items-center gap-5 text-[#64748B]">
            <div className="relative">
              <button
                ref={bundlesBtnRef}
                type="button"
                aria-expanded={bundlesMenuOpen}
                aria-haspopup="menu"
                onClick={() => setBundlesMenuOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 py-1 text-[#64748B] hover:text-[#0F172A] transition-colors cursor-pointer"
              >
                <Briefcase className="h-3.5 w-3.5 shrink-0 text-[#64748B]" aria-hidden="true" />
                <span>Gift Bundles</span>
                <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#64748B]" aria-hidden="true" />
              </button>
              {bundlesMenuOpen && (
                <div
                  role="menu"
                  aria-label="Gift bundles menu"
                  className="animate-avito-popover absolute left-0 top-full mt-1.5 z-50 w-56 rounded-xl border border-[#E2E8F0] bg-white p-1.5 shadow-lg"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      closeAllMenus();
                      onScrollToBundles();
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-[#0F172A] hover:bg-[#F1F5F9] cursor-pointer"
                  >
                    <Gift className="h-3.5 w-3.5 text-[#0284C7]" />
                    <span>Curated Gift Boxes</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      closeAllMenus();
                      onOpenCustomBox();
                    }}
                    className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-medium text-[#0F172A] hover:bg-[#F1F5F9] cursor-pointer"
                  >
                    <span>Custom Box Builder</span>
                    <span className="rounded bg-[#EAFBF0] px-1.5 py-0.5 text-[10px] font-bold text-[#027A32]">
                      -15%
                    </span>
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                closeAllMenus();
                onOpenRollCalc();
              }}
              aria-label="Wallpaper Roll Calculator"
              className="py-1 text-[#64748B] hover:text-[#0F172A] transition-colors cursor-pointer"
            >
              Roll Calculator
            </button>

            <button
              type="button"
              onClick={() => {
                closeAllMenus();
                onOpenCustomBox();
              }}
              className={`py-1 transition-colors cursor-pointer ${
                kindFilter === "custom_box"
                  ? "font-semibold text-[#0284C7]"
                  : "text-[#64748B] hover:text-[#0F172A]"
              }`}
            >
              Custom Box
            </button>

            <button
              type="button"
              onClick={() => {
                closeAllMenus();
                onOpenZoneModal();
              }}
              className="inline-flex items-center gap-1 py-1 text-[#64748B] hover:text-[#0F172A] transition-colors cursor-pointer"
            >
              <MapPin className="h-3.5 w-3.5 shrink-0 text-[#64748B]" aria-hidden="true" />
              <span>Delivery Areas</span>
            </button>
          </nav>

          {/* Right Customer Actions */}
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => {
                closeAllMenus();
                onSelectSavedTab();
              }}
              className="relative inline-flex items-center justify-center p-1 transition-colors cursor-pointer"
            >
              <Heart
                className={`h-[18px] w-[18px] transition-colors ${
                  kindFilter === "saved"
                    ? "fill-[#FF4053] text-[#FF4053]"
                    : "fill-[#CBD5E1] text-[#CBD5E1] hover:fill-[#94A3B8] hover:text-[#94A3B8]"
                }`}
              />
              <span className="sr-only">Saved {savedCount}</span>
              {savedCount > 0 && (
                <span className="absolute -top-0.5 -right-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#FF4053] px-1 text-[10px] font-bold leading-none text-white tabular-nums">
                  {savedCount > 99 ? "99+" : savedCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                closeAllMenus();
                onOpenCart();
              }}
              aria-label={cartCount > 99 ? `Bag (${cartCount})` : undefined}
              className="relative inline-flex items-center justify-center p-1 transition-colors cursor-pointer"
            >
              <ShoppingCart className="h-[18px] w-[18px] fill-[#CBD5E1] text-[#CBD5E1] hover:fill-[#94A3B8] hover:text-[#94A3B8] transition-colors" />
              <span className="sr-only">Bag </span>
              {cartCount > 0 && (
                <span className="absolute -top-0.5 -right-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#00AAFF] px-1 text-[10px] font-bold leading-none text-white tabular-nums">
                  {cartCount > 99 ? "99+" : cartCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                closeAllMenus();
                onOpenTracker();
              }}
              className="inline-flex items-center gap-1.5 py-1 text-[13px] font-normal text-[#0F172A] hover:text-[#0284C7] transition-colors cursor-pointer"
            >
              <Package className="h-3.5 w-3.5 shrink-0 text-[#475569]" aria-hidden="true" />
              <span>Track Order</span>
            </button>

            {currentUser ? (
              <div className="flex items-center gap-2">
                {currentUser.role === "admin" && (
                  <Link
                    href="/admin"
                    className="inline-flex items-center gap-1 rounded-full bg-[#EAF7FF] hover:bg-[#D8F0FF] px-3 py-1 text-xs font-bold text-[#0284C7] transition-colors"
                  >
                    <Settings className="h-3 w-3" />
                    <span>Store Manager</span>
                  </Link>
                )}
                <button
                  type="button"
                  onClick={() => {
                    closeAllMenus();
                    onOpenAccount();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#CBD5E1] bg-[#F8FAFC] hover:bg-[#F1F5F9] py-1 pr-3.5 pl-1.5 text-xs font-bold text-[#0F172A] transition-colors cursor-pointer"
                >
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#0F172A] text-[10px] font-bold text-white">
                    {currentUser.name.charAt(0).toUpperCase()}
                  </span>
                  <span className="max-w-[130px] truncate">
                    {currentUser.name.split(" ")[0]}
                  </span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  closeAllMenus();
                  onOpenAuth();
                }}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#00AAFF] hover:bg-[#0099F7] px-3.5 py-1.5 text-xs font-bold text-white shadow-2xs transition-colors cursor-pointer"
              >
                <User className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Sign in &amp; Register</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 2. Main Brand & Search Header */}
      <div className="border-b border-[#E2E8F0]/80 bg-white">
        {/* Desktop Single-Row Header */}
        <div className="hidden md:flex mx-auto max-w-[1312px] h-[68px] items-center gap-5 px-4">
          <button
            type="button"
            onClick={handleLogoReset}
            className="text-left cursor-pointer shrink-0 transition-opacity hover:opacity-90"
            aria-label="Wallpaper King and Kids Store Home"
          >
            <AvitoLogo />
          </button>

          {/* Curved #00AAFF Blue-Outlined Search Bar + Blue Search Button */}
          <form
            onSubmit={handleFormSubmit}
            className="flex flex-1 min-w-0 h-11 items-center rounded-full bg-[#00AAFF] p-[2px] transition-shadow duration-200 focus-within:shadow-[0_0_0_4px_rgba(0,170,255,0.16)]"
          >
            <div className="flex h-full flex-1 min-w-0 items-center rounded-full bg-white pl-4 pr-2">
              <Search
                className="h-4 w-4 shrink-0 text-[#757575]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search wallpapers, 3D wall panels, kids' bicycles, or baby gear..."
                aria-label="Search listings"
                className="h-full flex-1 min-w-0 bg-transparent px-3 text-[14.5px] font-normal text-[#000000] placeholder:text-[#757575] focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => onSearchChange("")}
                  aria-label="Clear search"
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[#666666] hover:bg-[#F2F1F0] hover:text-[#000000] transition-colors cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <button
              type="submit"
              className="h-full shrink-0 rounded-r-full bg-[#00AAFF] hover:bg-[#0099F7] active:bg-[#008CE0] px-6 text-[14.5px] font-medium text-white transition-colors cursor-pointer"
            >
              Search
            </button>
          </form>

          {/* Delivery Zone Selector */}
          <button
            type="button"
            onClick={() => {
              closeAllMenus();
              onOpenZoneModal();
            }}
            className="inline-flex max-w-[195px] shrink-0 items-start gap-1.5 rounded-xl border border-transparent hover:border-[#E2E8F0] hover:bg-[#F8FAFC] px-2.5 py-1.5 text-left text-[13px] leading-[17px] font-medium text-[#0F172A] hover:text-[#0284C7] transition-all cursor-pointer"
          >
            <Navigation
              className="mt-0.5 h-3.5 w-3.5 shrink-0 fill-[#0284C7] text-[#0284C7]"
              aria-hidden="true"
            />
            <span className="line-clamp-2">{zoneName}</span>
          </button>
        </div>

        {/* Mobile 2-Row Compact Header */}
        <div className="md:hidden relative px-3 py-2.5 space-y-2">
          {/* Row 1: Compact Logo + Location Pill + Roll Calc & Track Order */}
          <div className="flex items-center justify-between gap-1.5 min-w-0">
            <button
              type="button"
              onClick={handleLogoReset}
              className="text-left cursor-pointer shrink-0"
              aria-label="Wallpaper King and Kids Store Home"
            >
              <AvitoLogo compact />
            </button>

            <button
              type="button"
              onClick={() => {
                closeAllMenus();
                onOpenZoneModal();
              }}
              aria-label={`Delivery zone: ${zoneName}`}
              className="flex min-w-0 flex-1 max-w-[175px] items-center gap-1 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] hover:bg-[#F1F5F9] px-2.5 py-1.5 text-left text-xs font-medium text-[#0F172A] transition-colors cursor-pointer"
            >
              <Navigation
                className="h-3 w-3 shrink-0 fill-[#0284C7] text-[#0284C7]"
                aria-hidden="true"
              />
              <span className="min-w-0 flex-1 truncate">{mobileZoneLabel}</span>
            </button>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  closeAllMenus();
                  onOpenRollCalc();
                }}
                aria-label="Wallpaper Roll Calculator"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F0F9FF] text-[#0284C7] hover:bg-[#E0F2FE] transition cursor-pointer"
              >
                <Calculator className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  closeAllMenus();
                  onOpenTracker();
                }}
                aria-label="Track Order"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F1F5F9] text-[#334155] hover:bg-[#E2E8F0] transition cursor-pointer"
              >
                <Package className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  closeAllMenus();
                  if (currentUser) {
                    onOpenAccount();
                  } else {
                    onOpenAuth();
                  }
                }}
                aria-label={currentUser ? `Account: ${currentUser.name}` : "Sign in or Register"}
                className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold transition cursor-pointer ${
                  currentUser
                    ? "bg-[#0F172A] text-white"
                    : "bg-[#EAF7FF] text-[#0284C7] hover:bg-[#D8F0FF]"
                }`}
              >
                {currentUser ? (
                  currentUser.name.charAt(0).toUpperCase()
                ) : (
                  <User className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          </div>

          {/* Row 2: Full-Width Curved #00AAFF Search Bar */}
          <form
            onSubmit={handleFormSubmit}
            className="flex w-full h-10 items-center rounded-full bg-[#00AAFF] p-[2px] transition-shadow duration-200 focus-within:shadow-[0_0_0_3px_rgba(0,170,255,0.16)]"
          >
            <div className="flex h-full flex-1 min-w-0 items-center rounded-full bg-white pl-3 pr-1.5">
              <Search
                className="h-3.5 w-3.5 shrink-0 text-[#757575]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search wallpapers, bicycles & baby gear..."
                aria-label="Search listings"
                className="h-full flex-1 min-w-0 bg-transparent px-2 text-[13px] text-[#000000] placeholder:text-[#757575] focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => onSearchChange("")}
                  aria-label="Clear search"
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[#666666] hover:bg-[#F2F1F0] hover:text-[#000000] cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <button
              type="submit"
              className="h-full shrink-0 rounded-r-full bg-[#00AAFF] hover:bg-[#0099F7] px-4 text-xs font-semibold text-white transition-colors cursor-pointer"
            >
              Search
            </button>
          </form>
        </div>
      </div>
    </header>
  );
}
