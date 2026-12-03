"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Calculator, ChevronDown, ChevronRight, MapPin, Phone, Sparkles, X } from "lucide-react";
import {
  CartItem,
  CategoryRecord,
  CategorySlug,
  DeliveryZone,
  GiftBundle,
  Product,
  ProductKind,
  UserAccount,
} from "@/lib/types";
import { formatUgx, MERCHANT_PHONE_DISPLAY, MERCHANT_WHATSAPP } from "@/lib/uganda";
import { AccountPreferencesModal } from "./AccountPreferencesModal";
import { AuthModal } from "./AuthModal";
import { AvitoLogo } from "./AvitoLogo";
import { CategoryStrip, StoreViewMode } from "./CategoryStrip";
import { CheckoutDrawer } from "./CheckoutDrawer";
import { CustomBoxSection } from "./CustomBoxSection";
import { DeliveryZoneModal } from "./DeliveryZoneModal";
import { DeliveryZonesSection } from "./DeliveryZonesSection";
import { GiftBundlesSection } from "./GiftBundlesSection";
import { ListingCard } from "./ListingCard";
import { MobileBottomNav } from "./MobileBottomNav";
import { OrderTrackerModal } from "./OrderTrackerModal";
import { ProductDetailModal } from "./ProductDetailModal";
import { RollCalculator } from "./RollCalculator";
import { StoreHeader } from "./StoreHeader";

interface Props {
  initialCategories: CategoryRecord[];
  initialProducts: Product[];
  initialBundles: GiftBundle[];
  initialZones: DeliveryZone[];
  initialUser?: UserAccount | null;
  initialOpenItemKey?: string | null;
  initialTab?: string | null;
}

const FALLBACK_ZONE: DeliveryZone = {
  id: "zone-kla-central",
  tier: "kampala_central",
  name: "French Plaza & Kampala Central",
  areas: "French Plaza, Kampala Rd, Nakasero, Kololo, Bugolobi, Bukoto, Ntinda, Kamwokya",
  feeUgx: 5000,
  freeAboveUgx: 150000,
  etaLabel: "Same-day Boda (1–3 hrs)",
  transportMode: "SafeBoda / Express Store Rider",
  codAllowed: true,
  codNote: "Inspect before paying (Cash or Mobile Money on arrival)",
};

export function MarketplaceClient({
  initialCategories,
  initialProducts,
  initialBundles,
  initialZones,
  initialUser = null,
  initialOpenItemKey = null,
  initialTab = null,
}: Props) {
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(initialUser);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [kindFilter, setKindFilter] = useState<StoreViewMode>(() =>
    initialTab === "custom-box" || initialTab === "custom_box" ? "custom_box" : "all"
  );
  const [categoryFilter, setCategoryFilter] = useState<"all" | CategorySlug>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState<"featured" | "price_asc" | "price_desc" | "rating">(
    "featured"
  );
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({});

  const categoryKindMap = useMemo(() => {
    const map: Record<string, ProductKind> = {};
    for (const c of initialCategories) {
      map[c.slug] = c.kind;
    }
    return map;
  }, [initialCategories]);

  // Delivery Zone, Saved Items & Data Saver
  const safeZones = useMemo(
    () => (initialZones.length > 0 ? initialZones : [FALLBACK_ZONE]),
    [initialZones]
  );
  const [selectedZoneId, setSelectedZoneId] = useState<string>(
    initialUser?.preferences?.preferredZoneId || safeZones[1]?.id || safeZones[0].id
  );
  const selectedZone = useMemo(
    () =>
      safeZones.find((z) => z.id === selectedZoneId) ||
      safeZones[1] ||
      safeZones[0],
    [safeZones, selectedZoneId]
  );

  const [zoneModalOpen, setZoneModalOpen] = useState(false);
  const [savedIds, setSavedIds] = useState<string[]>(
    () => initialUser?.preferences?.savedProductIds || []
  );
  const lowDataMode = false;

  // Active Item Viewer (auto-opens if `?item=<slug|id|sku>` is in URL!)
  const [activeProduct, setActiveProduct] = useState<Product | null>(() => {
    if (!initialOpenItemKey) return null;
    const keyLower = initialOpenItemKey.toLowerCase();
    return (
      initialProducts.find(
        (p) =>
          p.slug.toLowerCase() === keyLower ||
          p.id.toLowerCase() === keyLower ||
          p.sku.toLowerCase() === keyLower
      ) ?? null
    );
  });

  const [calcModalOpen, setCalcModalOpen] = useState(false);
  const [calcWallpaper, setCalcWallpaper] = useState<Product | null>(
    () => initialProducts.find((p) => p.kind === "wallpaper") ?? null
  );
  const [cartOpen, setCartOpen] = useState(false);
  const [trackerOpen, setTrackerOpen] = useState(false);

  // Cart & Gift Notes (starts empty for a clean, professional shopper experience)
  const cartSeqRef = useRef(0);
  const [cart, setCart] = useState<CartItem[]>([]);

  const customBundleDiscount = useMemo(() => {
    const customLines = cart.filter(
      (item) =>
        item.id.startsWith("cust_") &&
        item.metaNote === "Custom 3+ Gift Box (-15%)"
    );
    const totalCustomQty = customLines.reduce((sum, item) => sum + item.quantity, 0);
    if (totalCustomQty < 3) return 0;
    const rawCustomSum = customLines.reduce(
      (sum, item) => sum + item.unitPriceUgx * item.quantity,
      0
    );
    return Math.round(rawCustomSum * 0.15);
  }, [cart]);

  const [giftNote, setGiftNote] = useState("");
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = setTimeout(() => setToastMessage(null), 2600);
  };

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!calcModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setCalcModalOpen(false);
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [calcModalOpen]);

  const wallpapers = useMemo(
    () => initialProducts.filter((p) => p.kind === "wallpaper"),
    [initialProducts]
  );
  const accessories = useMemo(
    () => initialProducts.filter((p) => p.kind === "accessory"),
    [initialProducts]
  );

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = initialProducts.filter((p) => {
      if (kindFilter === "saved" && !savedIds.includes(p.id)) return false;
      if (
        (kindFilter === "accessory" || kindFilter === "wallpaper") &&
        p.kind !== kindFilter
      ) {
        return false;
      }
      if (categoryFilter !== "all" && p.category !== categoryFilter) return false;
      if (q) {
        const hay = `${p.title} ${p.subtitle} ${p.sku} ${p.category} ${p.badges.join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sortBy === "price_asc") return [...list].sort((a, b) => a.priceUgx - b.priceUgx);
    if (sortBy === "price_desc") return [...list].sort((a, b) => b.priceUgx - a.priceUgx);
    if (sortBy === "rating") return [...list].sort((a, b) => b.rating - a.rating);
    return list;
  }, [initialProducts, kindFilter, savedIds, categoryFilter, searchQuery, sortBy]);

  const showSectionedHome =
    categoryFilter === "all" &&
    kindFilter === "all" &&
    !searchQuery.trim() &&
    sortBy === "featured";

  const featuredProducts = useMemo(() => {
    const favCats = new Set(currentUser?.preferences?.favoriteCategories || []);
    const style = currentUser?.preferences?.interiorStyle;

    const styleBoostCats = new Set<string>();
    if (style === "modern-luxury") styleBoostCats.add("luxury-wallpapers");
    if (style === "kids-nursery") {
      styleBoostCats.add("kids-wallpapers");
      styleBoostCats.add("bicycles-ride-ons");
      styleBoostCats.add("baby-gear-feeding");
      styleBoostCats.add("baby-clothing");
    }
    if (style === "natural-wood-brick") styleBoostCats.add("foam-bricks-slats");
    if (style === "outdoor-turf") styleBoostCats.add("turf-and-murals");

    if (favCats.size === 0 && !currentUser) {
      return initialProducts.filter((p) => p.isFeatured).slice(0, 8);
    }

    const scored = initialProducts.map((p, idx) => {
      let score = p.isFeatured ? 10 : 0;
      if (favCats.has(p.category)) score += 30;
      if (styleBoostCats.has(p.category)) score += 12;
      return { p, score, idx };
    });

    scored.sort((a, b) => b.score - a.score || a.idx - b.idx);
    return scored.slice(0, 8).map((x) => x.p);
  }, [initialProducts, currentUser]);

  const categorySections = useMemo(() => {
    const knownSlugs = new Set(initialCategories.map((c) => c.slug));
    const sections = initialCategories
      .map((cat) => ({
        category: cat,
        items: initialProducts.filter((p) => p.category === cat.slug),
      }))
      .filter((sec) => sec.items.length > 0);

    const uncategorized = initialProducts.filter((p) => !knownSlugs.has(p.category));
    if (uncategorized.length > 0) {
      sections.push({
        category: {
          id: "cat-other",
          slug: uncategorized[0].category,
          name: "New Arrivals",
          shortLabel: "New",
          subtitle: "Latest additions",
          kind: uncategorized[0].kind,
          thumbUrl: uncategorized[0].images[0] || "",
          sortOrder: 999,
          isActive: true,
        },
        items: uncategorized,
      });
    }
    return sections;
  }, [initialCategories, initialProducts]);

  const handleCategoryChange = (nextCat: "all" | CategorySlug) => {
    setCategoryFilter(nextCat);
    if (nextCat !== "all") {
      const expectedKind = categoryKindMap[nextCat];
      setKindFilter((prevKind) =>
        prevKind === "saved" ||
        prevKind === "custom_box" ||
        (prevKind !== "all" && expectedKind && prevKind !== expectedKind)
          ? "all"
          : prevKind
      );
    }
  };

  const handleKindChange = (nextKind: StoreViewMode) => {
    setKindFilter(nextKind);
    if (nextKind === "saved" || nextKind === "custom_box") {
      setCategoryFilter("all");
    } else if (nextKind !== "all") {
      setCategoryFilter((prevCat) =>
        prevCat !== "all" && categoryKindMap[prevCat] && categoryKindMap[prevCat] !== nextKind
          ? "all"
          : prevCat
      );
    }
  };

  const openCustomBoxTab = () => {
    setCategoryFilter("all");
    setSearchQuery("");
    setKindFilter("custom_box");
    const el = document.getElementById("catalog-feed");
    if (el) el.scrollIntoView({ behavior: "smooth" });
  };

  const openRollCalcModal = () => {
    if (wallpapers.length === 0) {
      showToast("No wallpaper listings available for roll calculation");
      return;
    }
    if (!calcWallpaper) {
      setCalcWallpaper(wallpapers[0]);
    }
    setCalcModalOpen(true);
  };

  const resetAllFilters = () => {
    setKindFilter("all");
    setCategoryFilter("all");
    setSearchQuery("");
    setSortBy("featured");
  };

  const scrollToBundles = () => {
    if (kindFilter === "custom_box") {
      setKindFilter("all");
      setTimeout(() => {
        document.getElementById("bundles-section")?.scrollIntoView({ behavior: "smooth" });
      }, 80);
      return;
    }
    const el = document.getElementById("bundles-section");
    if (el) el.scrollIntoView({ behavior: "smooth" });
  };

  const scrollToFeed = () => {
    if (kindFilter === "custom_box" && searchQuery.trim()) {
      setKindFilter("all");
    }
    const el = document.getElementById("catalog-feed");
    if (el) el.scrollIntoView({ behavior: "smooth" });
  };

  const applyUserPreferencesToStorefront = (u: UserAccount) => {
    setCurrentUser(u);
    if (u.preferences?.preferredZoneId) {
      setSelectedZoneId(u.preferences.preferredZoneId);
    }
    if (Array.isArray(u.preferences?.savedProductIds)) {
      setSavedIds(u.preferences.savedProductIds);
    }
  };

  const toggleSave = (id: string) => {
    setSavedIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      if (currentUser && currentUser.role !== "admin") {
        fetch("/api/auth/me", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            preferences: { savedProductIds: next },
          }),
        })
          .then((r) => (r.ok ? r.json() : null))
          .then((data) => {
            if (data?.user) setCurrentUser(data.user);
          })
          .catch(() => {});
      }
      return next;
    });
  };

  const addToCart = (product: Product, qty = 1, metaNote?: string) => {
    const nextId = `line_${Date.now()}_${++cartSeqRef.current}`;
    setCart((prev) => {
      const existingIdx = prev.findIndex(
        (i) => i.productId === product.id && i.metaNote === metaNote && !i.isBundle
      );
      if (existingIdx >= 0) {
        const copy = [...prev];
        copy[existingIdx] = {
          ...copy[existingIdx],
          quantity: copy[existingIdx].quantity + qty,
        };
        return copy;
      }
      return [
        ...prev,
        {
          id: nextId,
          productId: product.slug || product.id,
          title: product.title,
          sku: product.sku,
          kind: product.kind,
          unitPriceUgx: product.priceUgx,
          quantity: qty,
          unitLabel: product.unitLabel,
          image: product.images[0] ?? "",
          metaNote,
        },
      ];
    });
    showToast(`Added ${qty}× ${product.title.slice(0, 28)}... to bag`);
  };

  const handleAddCuratedBundle = (bundle: GiftBundle) => {
    const nextId = `bundle_${bundle.id}_${Date.now()}_${++cartSeqRef.current}`;
    setCart((prev) => [
      ...prev,
      {
        id: nextId,
        productId: bundle.id,
        title: bundle.title,
        sku: bundle.slug.slice(0, 12).toUpperCase(),
        kind: "accessory",
        unitPriceUgx: bundle.bundlePriceUgx,
        quantity: 1,
        unitLabel: "bundle",
        image: bundle.image,
        metaNote: `Bundle Savings: ${formatUgx(bundle.savingsUgx)}`,
        isBundle: true,
      },
    ]);
    showToast(`Added "${bundle.title}" to bag`);
    setCartOpen(true);
  };

  const handleAddCustomBundle = (selected: Product[], note: string) => {
    if (note) setGiftNote(note);
    const rawSum = selected.reduce((s, p) => s + p.priceUgx, 0);
    const discount = selected.length >= 3 ? Math.round(rawSum * 0.15) : 0;

    const newLines: CartItem[] = selected.map((p) => ({
      id: `cust_${p.id}_${Date.now()}_${++cartSeqRef.current}`,
      productId: p.slug || p.id,
      title: p.title,
      sku: p.sku,
      kind: p.kind,
      unitPriceUgx: p.priceUgx,
      quantity: 1,
      unitLabel: p.unitLabel,
      image: p.images[0] ?? "",
      metaNote: selected.length >= 3 ? "Custom 3+ Gift Box (-15%)" : undefined,
    }));

    setCart((prev) => [...prev, ...newLines]);
    showToast(
      discount > 0
        ? `Custom Box added with ${formatUgx(discount)} discount`
        : `Added ${selected.length} items to bag`
    );
    setCartOpen(true);
  };

  const updateCartQty = (id: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) =>
          item.id === id ? { ...item, quantity: item.quantity + delta } : item
        )
        .filter((item) => item.quantity > 0)
    );
  };

  const removeCartItem = (id: string) => {
    setCart((prev) => prev.filter((item) => item.id !== id));
  };

  const totalCartCount = cart.reduce((sum, i) => sum + i.quantity, 0);

  const activeCategoryName =
    categoryFilter !== "all"
      ? initialCategories.find((c) => c.slug === categoryFilter)?.name || categoryFilter
      : null;

  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#292929] pb-20 md:pb-0 overflow-x-clip">
      <StoreHeader
        categories={initialCategories}
        searchQuery={searchQuery}
        onSearchChange={(val) => {
          setSearchQuery(val);
          if (val.trim() && kindFilter === "custom_box") {
            setKindFilter("all");
          }
        }}
        onSearchSubmit={scrollToFeed}
        categoryFilter={categoryFilter}
        onCategoryChange={handleCategoryChange}
        kindFilter={kindFilter}
        onKindChange={handleKindChange}
        activeZone={selectedZone}
        onOpenZoneModal={() => setZoneModalOpen(true)}
        savedCount={savedIds.length}
        cartCount={totalCartCount}
        currentUser={currentUser}
        onOpenAuth={() => setAuthModalOpen(true)}
        onOpenAccount={() => setAccountModalOpen(true)}
        onOpenCart={() => setCartOpen(true)}
        onOpenTracker={() => setTrackerOpen(true)}
        onOpenRollCalc={openRollCalcModal}
        onOpenCustomBox={openCustomBoxTab}
        onScrollToBundles={scrollToBundles}
        onSelectSavedTab={() =>
          handleKindChange(kindFilter === "saved" ? "all" : "saved")
        }
        onResetAll={resetAllFilters}
      />

      {/* Slim Non-Sticky Mobile Location & Roll Calculator Bar (scrolls naturally out of the way) */}
      <div className="md:hidden border-b border-[#F1F5F9] bg-[#F8FAFC]/85 px-3.5 py-2">
        <div className="flex items-center justify-between gap-2 text-xs">
          <button
            type="button"
            onClick={() => setZoneModalOpen(true)}
            className="inline-flex min-w-0 flex-1 items-center gap-1.5 text-left text-[#475569] hover:text-[#0F172A] cursor-pointer"
          >
            <MapPin className="h-3.5 w-3.5 shrink-0 text-[#0284C7]" />
            <span className="truncate">
              Deliver to{" "}
              <strong className="font-semibold text-[#0F172A]">
                {selectedZone?.name ?? "French Plaza & Kampala Central"}
              </strong>
            </span>
            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#64748B]" />
          </button>

          <button
            type="button"
            onClick={openRollCalcModal}
            className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#EAF7FF] px-2.5 py-1 text-[11px] font-semibold text-[#0284C7] active:scale-95 transition cursor-pointer"
          >
            <Calculator className="h-3 w-3 shrink-0" />
            <span>Roll Calc</span>
          </button>
        </div>
      </div>

      <main
        id="catalog-feed"
        className="mx-auto max-w-[1312px] px-3 sm:px-4 pt-3 sm:pt-4 space-y-6 md:space-y-9"
      >
        {/* Visual Rubricator Category Tiles + Section Tabs */}
        <CategoryStrip
          categories={initialCategories}
          categoryFilter={categoryFilter}
          onCategoryChange={handleCategoryChange}
          kindFilter={kindFilter}
          onKindChange={handleKindChange}
          sortBy={sortBy}
          onSortChange={setSortBy}
          lowDataMode={lowDataMode}
          resultCount={filteredProducts.length}
          totalCount={initialProducts.length}
          accessoryCount={accessories.length}
          wallpaperCount={wallpapers.length}
          onResetFilters={resetAllFilters}
          onOpenRollCalc={openRollCalcModal}
        />

        {kindFilter === "custom_box" ? (
          /* Dedicated Custom Box Builder Tab View */
          <div className="animate-avito-fade-up space-y-8">
            <CustomBoxSection
              products={accessories}
              categories={initialCategories}
              zone={selectedZone}
              onAddCustomBundle={handleAddCustomBundle}
            />
            <GiftBundlesSection
              bundles={initialBundles}
              zone={selectedZone}
              onAddCuratedBundle={handleAddCuratedBundle}
            />
          </div>
        ) : showSectionedHome ? (
          /* Storefront Home: Recommended Picks + Respective Category Sections + Custom Box Section + Bundles */
          <div className="animate-avito-fade-up space-y-9">
            {featuredProducts.length > 0 && (
              <section aria-label="Recommended for you" className="space-y-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h1 className="text-[21px] sm:text-[26px] leading-[26px] sm:leading-[32px] font-bold text-[#000000]">
                      {currentUser && currentUser.role !== "admin"
                        ? `Recommended for ${currentUser.name.split(" ")[0]}`
                        : "Recommended for you"}
                    </h1>
                    {currentUser && currentUser.role !== "admin" && (
                      <button
                        type="button"
                        onClick={() => setAccountModalOpen(true)}
                        className="inline-flex items-center gap-1 rounded-full bg-[#EAF7FF] hover:bg-[#D8F0FF] px-2.5 py-0.5 text-xs font-semibold text-[#0284C7] transition cursor-pointer"
                      >
                        <Sparkles className="h-3 w-3" />
                        Personalize
                      </button>
                    )}
                  </div>
                  <span className="text-[13px] font-normal text-[#757575] tabular-nums">
                    {initialProducts.length} items in stock • {selectedZone.name}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-x-3 gap-y-5 sm:gap-x-4 sm:gap-y-6">
                  {featuredProducts.map((product) => (
                    <ListingCard
                      key={product.id}
                      product={product}
                      isSaved={savedIds.includes(product.id)}
                      lowDataMode={lowDataMode}
                      onToggleSave={toggleSave}
                      onOpenDetail={setActiveProduct}
                      onQuickAdd={(p) => addToCart(p, 1)}
                    />
                  ))}
                </div>
              </section>
            )}

            {/* Respective Category Sections */}
            {categorySections.map(({ category, items }) => {
              const isExpanded = Boolean(expandedSections[category.slug]);
              const visibleItems = isExpanded ? items : items.slice(0, 4);
              const hasMore = items.length > 4;

              return (
                <section
                  key={category.slug}
                  id={`section-${category.slug}`}
                  aria-label={category.name}
                  className="space-y-4 pt-4 border-t border-[#EFEFEF]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="text-[18px] sm:text-[22px] font-bold leading-tight text-[#000000]">
                          {category.name}
                        </h2>
                        <span className="rounded-full bg-[#F2F1F0] px-2.5 py-0.5 text-xs font-semibold text-[#595959] tabular-nums">
                          {items.length}
                        </span>
                      </div>
                      {category.subtitle && (
                        <p className="text-xs text-[#757575] mt-0.5">{category.subtitle}</p>
                      )}
                    </div>

                    <div className="flex items-center gap-3">
                      {hasMore && (
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedSections((prev) => ({
                              ...prev,
                              [category.slug]: !prev[category.slug],
                            }))
                          }
                          className="text-xs font-semibold text-[#595959] hover:text-[#000000] cursor-pointer"
                        >
                          {isExpanded ? "Show fewer" : `Show all ${items.length}`}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          handleCategoryChange(category.slug);
                          scrollToFeed();
                        }}
                        className="inline-flex items-center gap-0.5 text-xs sm:text-[13px] font-semibold text-[#006BB3] hover:text-[#0099F7] cursor-pointer"
                      >
                        <span>View category</span>
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-x-3 gap-y-5 sm:gap-x-4 sm:gap-y-6">
                    {visibleItems.map((product) => (
                      <ListingCard
                        key={product.id}
                        product={product}
                        isSaved={savedIds.includes(product.id)}
                        lowDataMode={lowDataMode}
                        onToggleSave={toggleSave}
                        onOpenDetail={setActiveProduct}
                        onQuickAdd={(p) => addToCart(p, 1)}
                      />
                    ))}
                  </div>
                </section>
              );
            })}

            {/* Dedicated Custom Box Builder Section */}
            <CustomBoxSection
              products={accessories}
              categories={initialCategories}
              zone={selectedZone}
              onAddCustomBundle={handleAddCustomBundle}
            />

            {/* Curated Gift Bundles Section */}
            <GiftBundlesSection
              bundles={initialBundles}
              zone={selectedZone}
              onAddCuratedBundle={handleAddCuratedBundle}
            />
          </div>
        ) : (
          /* Filtered / Sorted / Searched Single-Grid View */
          <section key={`${kindFilter}-${categoryFilter}`} aria-label="Product Listings" className="animate-avito-fade-up space-y-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h1 className="text-[21px] sm:text-[26px] leading-[26px] sm:leading-[32px] font-bold text-[#000000]">
                {kindFilter === "saved"
                  ? "Saved Listings"
                  : activeCategoryName
                    ? activeCategoryName
                    : kindFilter === "wallpaper"
                      ? "Wallpapers, 3D Panels, Murals & Turf"
                      : kindFilter === "accessory"
                        ? "Baby Clothing, Bedding & Gear"
                        : "Filtered Results"}
              </h1>
              <span className="text-xs font-medium text-[#757575] tabular-nums">
                {filteredProducts.length}{" "}
                {filteredProducts.length === 1 ? "item" : "items"} •{" "}
                {selectedZone.name}
              </span>
            </div>

            {filteredProducts.length === 0 ? (
              <div className="rounded-2xl border border-[#E5E5E5] bg-[#F7F7F7] p-8 sm:p-10 text-center space-y-3">
                <p className="text-sm sm:text-base font-bold text-[#000000]">
                  {kindFilter === "saved"
                    ? "You haven't saved any items yet"
                    : searchQuery.trim()
                    ? `No items found for "${searchQuery.trim()}"`
                    : "No items match your current selection"}
                </p>
                <p className="text-xs text-[#595959]">
                  {kindFilter === "saved"
                    ? "Tap the heart icon on any product to save it here for quick comparison."
                    : "Try clearing your search or viewing all categories."}
                </p>
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="inline-flex items-center justify-center rounded-xl bg-[#00AAFF] hover:bg-[#0099F7] px-4 py-2.5 text-xs font-bold text-white transition-colors cursor-pointer"
                >
                  Show All Items
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-x-3 gap-y-5 sm:gap-x-4 sm:gap-y-6">
                {filteredProducts.map((product) => (
                  <ListingCard
                    key={product.id}
                    product={product}
                    isSaved={savedIds.includes(product.id)}
                    lowDataMode={lowDataMode}
                    onToggleSave={toggleSave}
                    onOpenDetail={setActiveProduct}
                    onQuickAdd={(p) => addToCart(p, 1)}
                  />
                ))}
              </div>
            )}
          </section>
        )}

        {/* Kampala Boda & Upcountry Bus Delivery Zones */}
        <DeliveryZonesSection
          zones={safeZones}
          selectedZone={selectedZone}
          onSelectZone={(zone) => {
            setSelectedZoneId(zone.id);
            showToast(`Delivery zone set to ${zone.name}`);
          }}
        />
      </main>

      {/* Professional Commercial Footer with French Plaza Location & Social Media Handles */}
      <footer className="mt-12 md:mt-14 border-t border-[#E5E7EB] bg-[#F8FAFC] pt-10 pb-20 md:pb-10 px-3 sm:px-4 text-xs text-[#475569]">
        <div className="mx-auto max-w-[1312px] space-y-8">
          <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
            {/* Brand, French Plaza Location & Direct Phone */}
            <div className="space-y-2.5">
              <AvitoLogo compact />
              <p className="flex items-center gap-1.5 text-[13px] font-medium text-[#334155]">
                <MapPin className="h-4 w-4 shrink-0 text-[#0284C7]" aria-hidden="true" />
                <span>French Plaza, Kampala, Uganda</span>
              </p>
              <p className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#334155]">
                <Phone className="h-3.5 w-3.5 shrink-0 text-[#0284C7]" aria-hidden="true" />
                <span>Customer Care &amp; WhatsApp Orders:</span>
                <a
                  href={`https://wa.me/${MERCHANT_WHATSAPP}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-bold text-[#006BB3] hover:underline"
                >
                  {MERCHANT_PHONE_DISPLAY}
                </a>
              </p>
            </div>

            {/* Official Social Media Handles */}
            <div className="space-y-2.5">
              <span className="block text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                Follow Us on Social Media
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href="https://instagram.com/wallpaperkingug"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Instagram @wallpaperkingug"
                  className="inline-flex items-center gap-2 rounded-full border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-semibold text-[#0F172A] shadow-2xs transition-all hover:-translate-y-[1px] hover:border-[#E1306C] hover:text-[#E1306C]"
                >
                  <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
                    <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                    <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
                  </svg>
                  <span>@wallpaperkingug</span>
                </a>

                <a
                  href="https://tiktok.com/@wallpaperkingug"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="TikTok @wallpaperkingug"
                  className="inline-flex items-center gap-2 rounded-full border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-semibold text-[#0F172A] shadow-2xs transition-all hover:-translate-y-[1px] hover:border-[#0F172A] hover:bg-[#0F172A] hover:text-white"
                >
                  <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-2.88 2.5 2.89 2.89 0 0 1-2.89-2.89 2.89 2.89 0 0 1 2.89-2.89c.28 0 .54.04.79.1V9.01a6.27 6.27 0 0 0-.79-.05 6.34 6.34 0 0 0-6.34 6.34 6.34 6.34 0 0 0 6.34 6.34 6.34 6.34 0 0 0 6.33-6.34V8.73a8.19 8.19 0 0 0 4.77 1.52V6.8a4.84 4.84 0 0 1-1-.11z" />
                  </svg>
                  <span>@wallpaperkingug</span>
                </a>

                <a
                  href="https://facebook.com/wallpaperkingug"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Facebook Wallpaper King and Kids Store"
                  className="inline-flex items-center gap-2 rounded-full border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-semibold text-[#0F172A] shadow-2xs transition-all hover:-translate-y-[1px] hover:border-[#1877F2] hover:text-[#1877F2]"
                >
                  <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M22 12c0-5.52-4.48-10-10-10S2 6.48 2 12c0 4.84 3.44 8.87 8 9.8V15H8v-3h2V9.5C10 7.57 11.57 6 13.5 6H16v3h-2c-.55 0-1 .45-1 1v2h3v3h-3v6.95c5.05-.5 9-4.76 9-9.95z" />
                  </svg>
                  <span>Wallpaper King UG</span>
                </a>

                <a
                  href="https://x.com/wallpaperkingug"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="X @wallpaperkingug"
                  className="inline-flex items-center gap-2 rounded-full border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-semibold text-[#0F172A] shadow-2xs transition-all hover:-translate-y-[1px] hover:border-[#0F172A] hover:text-[#0F172A]"
                >
                  <svg className="h-3.5 w-3.5 shrink-0" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                  </svg>
                  <span>@wallpaperkingug</span>
                </a>

                <a
                  href={`https://wa.me/${MERCHANT_WHATSAPP}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`WhatsApp ${MERCHANT_PHONE_DISPLAY}`}
                  className="inline-flex items-center gap-2 rounded-full border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-semibold text-[#0F172A] shadow-2xs transition-all hover:-translate-y-[1px] hover:border-[#027A32] hover:text-[#027A32]"
                >
                  <svg className="h-4 w-4 shrink-0 text-[#04C853]" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91C21.95 6.45 17.5 2 12.04 2zm5.82 14.01c-.24.68-1.41 1.3-1.95 1.38-.5.08-1.13.11-1.83-.11-.42-.13-.97-.31-1.66-.61-2.92-1.26-4.83-4.21-4.97-4.4-.15-.2-1.19-1.58-1.19-3.02 0-1.44.75-2.14 1.02-2.44.27-.29.59-.37.79-.37.2 0 .39.01.57.01.18.01.43-.07.67.51.24.59.83 2.03.9 2.18.07.15.12.32.02.51-.1.2-.15.32-.29.49-.15.17-.31.38-.44.51-.15.15-.3.31-.13.61.17.29.76 1.25 1.63 2.02 1.12 1 2.06 1.31 2.35 1.46.29.15.46.12.63-.07.17-.2.73-.85.93-1.15.2-.29.39-.24.66-.15.27.1 1.71.81 2 .95.29.15.49.22.56.34.07.13.07.71-.17 1.39z" />
                  </svg>
                  <span>{MERCHANT_PHONE_DISPLAY}</span>
                </a>
              </div>
            </div>
          </div>

          {/* Bottom Bar: Copyright, UGX Payment Methods & Staff Admin */}
          <div className="flex flex-col sm:flex-row flex-wrap items-start sm:items-center justify-between gap-3 border-t border-[#E2E8F0] pt-5 text-[11px] font-medium text-[#64748B]">
            <span>
              &copy; {new Date().getFullYear()} Wallpaper King and Kids Store &bull; French Plaza, Kampala
            </span>

            <div className="flex flex-wrap items-center gap-2.5">
              <span>MTN Mobile Money</span>
              <span>&bull;</span>
              <span>Airtel Money</span>
              <span>&bull;</span>
              <span>Visa &amp; Mastercard</span>
              <span>&bull;</span>
              <span>Cash on Delivery (Kampala)</span>
            </div>
          </div>
        </div>
      </footer>

      {/* Mobile Bottom Nav + Floating WhatsApp */}
      <MobileBottomNav
        kindFilter={kindFilter}
        savedCount={savedIds.length}
        cartCount={totalCartCount}
        onSelectExplore={() => {
          setKindFilter("all");
          setCategoryFilter("all");
          window.scrollTo({ top: 0, behavior: "smooth" });
        }}
        onSelectWallpapers={() => {
          handleKindChange("wallpaper");
          window.scrollTo({ top: 0, behavior: "smooth" });
        }}
        onSelectCustomBox={openCustomBoxTab}
        onToggleSaved={() =>
          handleKindChange(kindFilter === "saved" ? "all" : "saved")
        }
        onOpenCart={() => setCartOpen(true)}
      />

      {/* Toast Notification */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-16 md:bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full bg-[#292929] px-4 py-2 text-xs font-bold text-white shadow-lg"
        >
          {toastMessage}
        </div>
      )}

      {/* Standalone Wallpaper Roll Calculator Modal */}
      {calcModalOpen && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setCalcModalOpen(false);
          }}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 p-0 sm:p-4"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="roll-calc-modal-title"
            className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-2xl sm:rounded-2xl border border-[#E5E5E5] bg-[#FFFFFF] shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-[#EFEFEF] px-5 py-4">
              <h3
                id="roll-calc-modal-title"
                className="text-[18px] font-bold text-[#000000]"
              >
                Room Wallpaper &amp; Panel Calculator
              </h3>
              <button
                type="button"
                onClick={() => setCalcModalOpen(false)}
                aria-label="Close roll calculator"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F2F1F0] text-[#292929] hover:bg-[#E5E5E5] transition cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-4 sm:p-5">
              {calcWallpaper ? (
                <RollCalculator
                  product={calcWallpaper}
                  allWallpapers={wallpapers}
                  onSelectWallpaper={setCalcWallpaper}
                  zone={selectedZone}
                  onAddCalculatedRolls={(prod, rolls, summary) => {
                    addToCart(prod, rolls, summary);
                    setCalcModalOpen(false);
                    setCartOpen(true);
                  }}
                />
              ) : (
                <p className="rounded-xl bg-[#F2F1F0] p-4 text-center text-xs font-medium text-[#595959]">
                  No wallpaper listings are currently available for roll calculation.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Delivery Zone Picker Modal */}
      <DeliveryZoneModal
        open={zoneModalOpen}
        zones={safeZones}
        selectedZone={selectedZone}
        onSelectZone={(z) => {
          setSelectedZoneId(z.id);
          showToast(`Delivery zone set to ${z.name}`);
        }}
        onClose={() => setZoneModalOpen(false)}
      />

      {/* Product Detail + Strictly Scoped Photo/Zoom Viewer + Embedded Roll Calc Modal */}
      <ProductDetailModal
        key={activeProduct?.id ?? "closed"}
        product={activeProduct}
        zone={selectedZone}
        isSaved={activeProduct ? savedIds.includes(activeProduct.id) : false}
        onToggleSave={toggleSave}
        onClose={() => setActiveProduct(null)}
        onAddToCart={addToCart}
      />

      {/* Checkout & Payment Drawer */}
      <CheckoutDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        items={cart}
        zones={safeZones}
        selectedZone={selectedZone}
        onSelectZone={(z) => setSelectedZoneId(z.id)}
        onUpdateQty={updateCartQty}
        onRemoveItem={removeCartItem}
        onClearCart={() => {
          setCart([]);
        }}
        bundleDiscountUgx={customBundleDiscount}
        giftNote={giftNote}
        onGiftNoteChange={setGiftNote}
        currentUser={currentUser}
      />

      {/* Unified Sign-In, Dual Email + Phone OTP Registration & Google Sign-In Modal */}
      <AuthModal
        open={authModalOpen}
        zones={safeZones}
        onClose={() => setAuthModalOpen(false)}
        onAuthSuccess={(u, msg) => {
          applyUserPreferencesToStorefront(u);
          if (msg) showToast(msg);
        }}
      />

      {/* Personal Account, Preferences & Orders Modal */}
      <AccountPreferencesModal
        open={accountModalOpen}
        user={currentUser}
        categories={initialCategories}
        zones={safeZones}
        onClose={() => setAccountModalOpen(false)}
        onUserUpdated={(u) => {
          applyUserPreferencesToStorefront(u);
          showToast("Personal preferences updated!");
        }}
        onSignedOut={() => {
          setCurrentUser(null);
          setSavedIds([]);
          showToast("Signed out");
        }}
      />

      {/* Order Status Tracker Modal */}
      <OrderTrackerModal
        key={trackerOpen ? "tracker-open" : "tracker-closed"}
        open={trackerOpen}
        onClose={() => setTrackerOpen(false)}
      />
    </div>
  );
}
