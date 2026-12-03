"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  Edit3,
  ExternalLink,
  FolderOpen,
  ImagePlus,
  Layers,
  Loader2,
  Lock,
  LogOut,
  MessageCircle,
  Package,
  Plus,
  Save,
  Search,
  ShoppingBag,
  Star,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { AvitoLogo } from "@/components/AvitoLogo";
import {
  AgeGroup,
  CategoryRecord,
  OrderRecord,
  PaymentStatus,
  Product,
  ProductKind,
  WallpaperSpecs,
} from "@/lib/types";
import { formatUgx, PAYMENT_METHOD_LABELS } from "@/lib/uganda";

interface LibraryImageItem {
  name: string;
  url: string;
  source: "folder" | "uploaded";
  isAssigned: boolean;
}

interface Props {
  initialAuthenticated: boolean;
  usingDefaultPasscode: boolean;
  initialCategories: CategoryRecord[];
  initialProducts: Product[];
  initialOrders: OrderRecord[];
  dbEngine: string;
}

const ALL_AGE_GROUPS: AgeGroup[] = ["0-12m", "1-3y", "4-6y", "7-9y", "10-12y"];

const DEFAULT_WP_SPECS: WallpaperSpecs = {
  rollWidthM: 0.53,
  rollLengthM: 10,
  patternRepeatCm: 53,
  application: "paste-the-wall",
  washability: "Extra-Washable",
  finish: "Breathable Matte Non-Woven",
  roomPalette: ["#F5F5F5", "#00AAFF", "#292929"],
};

export function AdminDashboardClient({
  initialAuthenticated,
  initialCategories,
  initialProducts,
  initialOrders,
}: Props) {
  const [authenticated, setAuthenticated] = useState(initialAuthenticated);
  const [usernameInput, setUsernameInput] = useState("");
  const [passcodeInput, setPasscodeInput] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  const [activeTab, setActiveTab] = useState<"products" | "categories" | "media" | "orders">(
    "products"
  );
  const [categories, setCategories] = useState<CategoryRecord[]>(initialCategories);
  const [products, setProducts] = useState<Product[]>(initialProducts);
  const [orders, setOrders] = useState<OrderRecord[]>(initialOrders);
  const [libraryImages, setLibraryImages] = useState<LibraryImageItem[]>([]);
  const [loadingMedia, setLoadingMedia] = useState(false);

  // Filters
  const [search, setSearch] = useState("");
  const [catFilter, setCatFilter] = useState<string>("all");
  const [kindFilter, setKindFilter] = useState<"all" | ProductKind>("all");
  const [mediaFilter, setMediaFilter] = useState<"all" | "unassigned" | "assigned">("all");
  const [mediaSearch, setMediaSearch] = useState("");

  // Inline quick edits state: productId -> { priceUgx, stockQty, category }
  const [inlineDrafts, setInlineDrafts] = useState<
    Record<string, { priceUgx: string; stockQty: string; category: string }>
  >({});
  const [savingRowId, setSavingRowId] = useState<string | null>(null);

  // Toast
  const [toast, setToast] = useState<string | null>(null);
  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2800);
  };

  // Product Editor Modal State
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [pTitle, setPTitle] = useState("");
  const [pSubtitle, setPSubtitle] = useState("");
  const [pSku, setPSku] = useState("");
  const [pDesc, setPDesc] = useState("");
  const [pKind, setPKind] = useState<ProductKind>("accessory");
  const [pCategory, setPCategory] = useState<string>("");
  const [pAges, setPAges] = useState<AgeGroup[]>(["0-12m", "1-3y"]);
  const [pPrice, setPPrice] = useState("55000");
  const [pCompareAt, setPCompareAt] = useState("");
  const [pUnit, setPUnit] = useState("piece");
  const [pStock, setPStock] = useState("25");
  const [pLocation, setPLocation] = useState("Kampala • French Plaza");
  const [pBadges, setPBadges] = useState("Verified, COD Ready");
  const [pFeatured, setPFeatured] = useState(false);
  const [pImages, setPImages] = useState<string[]>([]);
  const [pWpSpecs, setPWpSpecs] = useState<WallpaperSpecs>(DEFAULT_WP_SPECS);
  const [savingProduct, setSavingProduct] = useState(false);
  const [productModalError, setProductModalError] = useState<string | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [imagePickerOpen, setImagePickerOpen] = useState(false);
  const [pickerSearch, setPickerSearch] = useState("");
  const [pickerTarget, setPickerTarget] = useState<"product" | "category">("product");

  // Category Editor Modal State
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [cName, setCName] = useState("");
  const [cShortLabel, setCShortLabel] = useState("");
  const [cSubtitle, setCSubtitle] = useState("");
  const [cKind, setCKind] = useState<ProductKind>("accessory");
  const [cThumbUrl, setCThumbUrl] = useState("");
  const [cSortOrder, setCSortOrder] = useState("10");
  const [cIsActive, setCIsActive] = useState(true);
  const [savingCat, setSavingCat] = useState(false);

  const refreshAllAdminData = useCallback(async () => {
    setLoadingMedia(true);
    try {
      const [prodRes, imgRes, ordRes] = await Promise.all([
        fetch("/api/admin/products", { cache: "no-store" }),
        fetch("/api/admin/product-images", { cache: "no-store" }),
        fetch("/api/admin/orders", { cache: "no-store" }),
      ]);
      if (prodRes.ok) {
        const pJson = await prodRes.json();
        setProducts(pJson.products || []);
        setCategories(pJson.categories || []);
      }
      if (imgRes.ok) {
        const iJson = await imgRes.json();
        setLibraryImages(iJson.images || []);
      }
      if (ordRes.ok) {
        const oJson = await ordRes.json();
        setOrders(oJson.orders || []);
      }
    } finally {
      setLoadingMedia(false);
    }
  }, []);

  useEffect(() => {
    if (authenticated) {
      refreshAllAdminData();
    }
  }, [authenticated, refreshAllAdminData]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthLoading(true);
    setAuthError(null);
    try {
      const res = await fetch("/api/admin/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: usernameInput.trim() || "admin",
          passcode: passcodeInput,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Login failed");
      setAuthenticated(true);
      setPasscodeInput("");
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "Invalid passcode");
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/admin/auth", { method: "DELETE" });
    setAuthenticated(false);
  };

  const openCreateProduct = (prefillImageUrl?: string) => {
    const defaultCat = categories[0];
    setEditingProductId(null);
    setProductModalError(null);
    setPTitle("");
    setPSubtitle("");
    setPSku("");
    setPDesc("");
    setPKind(defaultCat?.kind || "accessory");
    setPCategory(defaultCat?.slug || "bicycles-ride-ons");
    setPAges(["0-12m", "1-3y", "4-6y"]);
    setPPrice("55000");
    setPCompareAt("68000");
    setPUnit(defaultCat?.kind === "wallpaper" ? "roll" : "piece");
    setPStock("30");
    setPLocation("Kampala • French Plaza");
    setPBadges("COD Ready, Verified");
    setPFeatured(false);
    setPImages(prefillImageUrl ? [prefillImageUrl] : []);
    setPWpSpecs(DEFAULT_WP_SPECS);
    setProductModalOpen(true);
  };

  const openEditProduct = (p: Product) => {
    setEditingProductId(p.id);
    setProductModalError(null);
    setPTitle(p.title);
    setPSubtitle(p.subtitle);
    setPSku(p.sku);
    setPDesc(p.description);
    setPKind(p.kind);
    setPCategory(p.category);
    setPAges(p.ageGroups);
    setPPrice(String(p.priceUgx));
    setPCompareAt(p.compareAtUgx ? String(p.compareAtUgx) : "");
    setPUnit(p.unitLabel);
    setPStock(String(p.stockQty));
    setPLocation(p.locationTag);
    setPBadges(p.badges.join(", "));
    setPFeatured(p.isFeatured);
    setPImages(p.images);
    setPWpSpecs(p.wallpaperSpecs || DEFAULT_WP_SPECS);
    setProductModalOpen(true);
  };

  const handleUploadFiles = async (fileList: FileList | null, attachToTarget?: "product" | "category" | "library") => {
    if (!fileList || fileList.length === 0) return;
    setUploadingPhoto(true);
    try {
      const form = new FormData();
      Array.from(fileList).forEach((f) => form.append("files", f));
      const res = await fetch("/api/admin/product-images", {
        method: "POST",
        body: form,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Upload failed");

      const urls: string[] = data.urls || [];
      if (attachToTarget === "product") {
        setPImages((prev) => [...prev, ...urls]);
      } else if (attachToTarget === "category" && urls[0]) {
        setCThumbUrl(urls[0]);
      }
      await refreshAllAdminData();
      notify(`Uploaded & WebP-compressed ${urls.length} photo(s)`);
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to upload photo");
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSaveProductModal = async (e: React.FormEvent) => {
    e.preventDefault();
    setProductModalError(null);
    if (!pTitle.trim()) {
      setProductModalError("Please enter a product title.");
      return;
    }
    if (pImages.length === 0) {
      setProductModalError("Please attach at least 1 product image (click 'Pick from Folder' or 'Upload New').");
      return;
    }
    setSavingProduct(true);
    try {
      const fallbackCat =
        pCategory ||
        categories.find((c) => c.kind === pKind)?.slug ||
        categories[0]?.slug ||
        "bicycles-ride-ons";

      const payload = {
        title: pTitle.trim(),
        subtitle: (pSubtitle || pTitle).trim(),
        sku: pSku.trim(),
        description: (pDesc || pSubtitle || pTitle).trim(),
        kind: pKind,
        category: fallbackCat,
        ageGroups: pAges,
        priceUgx: Math.max(0, Number(pPrice) || 0),
        compareAtUgx: pCompareAt && Number(pCompareAt) > 0 ? Number(pCompareAt) : null,
        unitLabel: pUnit.trim() || (pKind === "wallpaper" ? "roll" : "piece"),
        stockQty: Math.max(0, Number(pStock) || 0),
        locationTag: pLocation.trim() || "Kampala • French Plaza",
        badges: pBadges
          .split(",")
          .map((b) => b.trim())
          .filter(Boolean),
        isFeatured: pFeatured,
        images: pImages,
        wallpaperSpecs: pKind === "wallpaper" ? pWpSpecs : null,
      };

      const res = await fetch(
        editingProductId
          ? `/api/admin/products/${encodeURIComponent(editingProductId)}`
          : "/api/admin/products",
        {
          method: editingProductId ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Save failed");

      await refreshAllAdminData();
      setProductModalOpen(false);
      notify(editingProductId ? "Product updated!" : "New product published!");
    } catch (err) {
      setProductModalError(err instanceof Error ? err.message : "Could not save product");
    } finally {
      setSavingProduct(false);
    }
  };

  const handleSaveInlineRow = async (p: Product) => {
    const draft = inlineDrafts[p.id];
    if (!draft) return;
    setSavingRowId(p.id);
    try {
      const matchedCat = categories.find((c) => c.slug === draft.category);
      const res = await fetch(`/api/admin/products/${encodeURIComponent(p.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          priceUgx: Number(draft.priceUgx),
          stockQty: Number(draft.stockQty),
          category: draft.category,
          ...(matchedCat ? { kind: matchedCat.kind } : {}),
        }),
      });
      if (!res.ok) throw new Error("Failed to save inline update");
      const { product: updated } = await res.json();
      setProducts((prev) => prev.map((x) => (x.id === p.id ? updated : x)));
      setInlineDrafts((prev) => {
        const next = { ...prev };
        delete next[p.id];
        return next;
      });
      notify(`Saved ${updated.title.slice(0, 26)}...`);
    } catch (err) {
      alert(err instanceof Error ? err.message : "Update failed");
    } finally {
      setSavingRowId(null);
    }
  };

  const handleToggleFeatured = async (p: Product) => {
    const res = await fetch(`/api/admin/products/${encodeURIComponent(p.id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isFeatured: !p.isFeatured }),
    });
    if (res.ok) {
      const { product: updated } = await res.json();
      setProducts((prev) => prev.map((x) => (x.id === p.id ? updated : x)));
      notify(updated.isFeatured ? "Marked as Featured" : "Removed from Featured");
    }
  };

  const handleDeleteProduct = async (p: Product) => {
    if (!confirm(`Delete "${p.title}" from the store?`)) return;
    const res = await fetch(`/api/admin/products/${encodeURIComponent(p.id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      await refreshAllAdminData();
      notify("Product deleted");
    }
  };

  const openCreateCategory = () => {
    setEditingCatId(null);
    setCName("");
    setCShortLabel("");
    setCSubtitle("");
    setCKind("accessory");
    setCThumbUrl(libraryImages[0]?.url || "/product-images/161.jpeg");
    setCSortOrder(String(categories.length + 1));
    setCIsActive(true);
    setCatModalOpen(true);
  };

  const openEditCategory = (c: CategoryRecord) => {
    setEditingCatId(c.id);
    setCName(c.name);
    setCShortLabel(c.shortLabel);
    setCSubtitle(c.subtitle);
    setCKind(c.kind);
    setCThumbUrl(c.thumbUrl);
    setCSortOrder(String(c.sortOrder));
    setCIsActive(c.isActive);
    setCatModalOpen(true);
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCat(true);
    try {
      const res = await fetch(
        editingCatId
          ? `/api/admin/categories/${encodeURIComponent(editingCatId)}`
          : "/api/admin/categories",
        {
          method: editingCatId ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: cName,
            shortLabel: cShortLabel || cName.slice(0, 22),
            subtitle: cSubtitle,
            kind: cKind,
            thumbUrl: cThumbUrl,
            sortOrder: Number(cSortOrder) || 10,
            isActive: cIsActive,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Category save failed");
      await refreshAllAdminData();
      setCatModalOpen(false);
      notify(editingCatId ? "Category updated!" : "New category created!");
    } catch (err) {
      alert(err instanceof Error ? err.message : "Could not save category");
    } finally {
      setSavingCat(false);
    }
  };

  const handleDeleteCategory = async (c: CategoryRecord) => {
    if (!confirm(`Delete category "${c.name}"?`)) return;
    const res = await fetch(`/api/admin/categories/${encodeURIComponent(c.id)}`, {
      method: "DELETE",
    });
    const data = await res.json();
    if (!res.ok) {
      alert(data.error || "Cannot delete category");
      return;
    }
    await refreshAllAdminData();
    notify("Category deleted");
  };

  const handleOrderStatusChange = async (orderRef: string, paymentStatus: PaymentStatus) => {
    const res = await fetch("/api/admin/orders", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orderRef, paymentStatus }),
    });
    if (res.ok) {
      const { order } = await res.json();
      setOrders((prev) => prev.map((o) => (o.orderRef === orderRef ? order : o)));
      notify(`Order ${orderRef} marked ${paymentStatus}`);
    }
  };

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (catFilter !== "all" && p.category !== catFilter) return false;
      if (kindFilter !== "all" && p.kind !== kindFilter) return false;
      if (q) {
        const hay = `${p.title} ${p.sku} ${p.subtitle} ${p.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [products, catFilter, kindFilter, search]);

  const filteredLibrary = useMemo(() => {
    const q = mediaSearch.trim().toLowerCase();
    return libraryImages.filter((item) => {
      if (mediaFilter === "unassigned" && item.isAssigned) return false;
      if (mediaFilter === "assigned" && !item.isAssigned) return false;
      if (q && !item.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [libraryImages, mediaFilter, mediaSearch]);

  const pickerImages = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    const base = q
      ? libraryImages.filter((item) => item.name.toLowerCase().includes(q))
      : libraryImages;
    // Show unassigned photos first so newly dropped files in `product images/` are right at the top
    return [...base].sort((a, b) => Number(a.isAssigned) - Number(b.isAssigned));
  }, [libraryImages, pickerSearch]);

  const unassignedCount = useMemo(
    () => libraryImages.filter((i) => !i.isAssigned).length,
    [libraryImages]
  );

  // ================= LOGIN GATE =================
  if (!authenticated) {
    return (
      <div className="min-h-screen bg-[#F7F7F7] flex flex-col items-center justify-center p-4">
        <div className="w-full max-w-md rounded-2xl border border-[#E5E5E5] bg-white p-6 sm:p-8 shadow-sm space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <AvitoLogo />
            <span className="rounded-full bg-[#EAF7FF] px-3 py-1 text-xs font-bold text-[#006BB3]">
              Admin Portal
            </span>
          </div>

          <div>
            <h1 className="text-xl font-bold text-[#000000]">Sign in to Store Manager</h1>
            <p className="mt-1 text-xs text-[#595959]">
              Manage products, categories, product photos, and customer orders for Wallpaper King
              and Kids Store.
            </p>
          </div>

          <form onSubmit={handleLogin} className="space-y-3">
            <div>
              <label className="block text-xs font-bold text-[#292929] mb-1">
                Admin Username
              </label>
              <input
                required
                type="text"
                value={usernameInput}
                onChange={(e) => setUsernameInput(e.target.value)}
                placeholder="Enter admin username..."
                className="w-full rounded-xl border border-[#E5E5E5] bg-[#F7F7F7] px-3 py-2.5 text-sm font-medium text-[#000000] focus:border-[#00AAFF] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#292929] mb-1">
                Password
              </label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#757575]" />
                <input
                  required
                  type="password"
                  value={passcodeInput}
                  onChange={(e) => setPasscodeInput(e.target.value)}
                  placeholder="Enter admin password..."
                  className="w-full rounded-xl border border-[#E5E5E5] bg-[#F7F7F7] py-2.5 pr-3 pl-9 text-sm font-medium text-[#000000] focus:border-[#00AAFF] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            {authError && (
              <p className="rounded-xl bg-[#FFF0F2] px-3 py-2 text-xs font-semibold text-[#C91E32]">
                {authError}
              </p>
            )}

            <button
              type="submit"
              disabled={authLoading}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#00AAFF] hover:bg-[#0099F7] py-2.5 text-sm font-bold text-white transition cursor-pointer"
            >
              {authLoading && <Loader2 className="h-4 w-4 animate-spin" />}
              Sign In to Admin
            </button>
          </form>

          <div className="pt-2 border-t border-[#EFEFEF] text-center">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#006BB3] hover:underline"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back to Storefront
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // ================= AUTHENTICATED DASHBOARD =================
  return (
    <div className="min-h-screen bg-[#F7F7F7] text-[#292929] pb-16">
      {/* Top Sticky Admin Header */}
      <header className="sticky top-0 z-30 border-b border-[#E5E5E5] bg-white">
        <div className="mx-auto flex max-w-[1312px] flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <AvitoLogo compact />
            <span className="rounded-lg bg-[#0F172A] px-2.5 py-1 text-[11px] font-bold text-white">
              Store Manager
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5E5E5] bg-white hover:bg-[#F2F1F0] px-3 py-2 text-xs font-semibold text-[#000000] transition"
            >
              <ExternalLink className="h-3.5 w-3.5 text-[#006BB3]" />
              Live Storefront
            </Link>

            <button
              type="button"
              onClick={() => openCreateProduct()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#00AAFF] hover:bg-[#0099F7] px-3.5 py-2 text-xs font-bold text-white transition cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Add Product
            </button>

            <button
              type="button"
              onClick={openCreateCategory}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#F2F1F0] hover:bg-[#E5E5E5] px-3 py-2 text-xs font-semibold text-[#000000] transition cursor-pointer"
            >
              <Layers className="h-3.5 w-3.5 text-[#006BB3]" />
              New Category
            </button>

            <button
              type="button"
              onClick={handleLogout}
              title="Sign out"
              className="inline-flex items-center gap-1 rounded-xl bg-[#F2F1F0] hover:bg-[#FFE0E4] hover:text-[#C91E32] px-2.5 py-2 text-xs font-semibold text-[#595959] transition cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1312px] px-4 pt-5 space-y-5">
        {/* KPI Summary Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={() => setActiveTab("products")}
            className={`rounded-2xl border p-4 text-left transition cursor-pointer ${
              activeTab === "products"
                ? "border-[#00AAFF] bg-white ring-2 ring-[#00AAFF]/20"
                : "border-[#E5E5E5] bg-white hover:border-[#BDBDBD]"
            }`}
          >
            <div className="flex items-center justify-between text-xs font-semibold text-[#757575]">
              <span>Total Products</span>
              <Package className="h-4 w-4 text-[#00AAFF]" />
            </div>
            <div className="mt-1 text-2xl font-extrabold text-[#000000] tabular-nums">
              {products.length}
            </div>
            <div className="mt-0.5 text-[11px] text-[#595959]">
              {products.filter((p) => p.kind === "accessory").length} baby/gear •{" "}
              {products.filter((p) => p.kind === "wallpaper").length} wall/turf
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("categories")}
            className={`rounded-2xl border p-4 text-left transition cursor-pointer ${
              activeTab === "categories"
                ? "border-[#00AAFF] bg-white ring-2 ring-[#00AAFF]/20"
                : "border-[#E5E5E5] bg-white hover:border-[#BDBDBD]"
            }`}
          >
            <div className="flex items-center justify-between text-xs font-semibold text-[#757575]">
              <span>Store Categories</span>
              <Layers className="h-4 w-4 text-[#965EEB]" />
            </div>
            <div className="mt-1 text-2xl font-extrabold text-[#000000] tabular-nums">
              {categories.length}
            </div>
            <div className="mt-0.5 text-[11px] text-[#595959]">
              {categories.filter((c) => c.isActive).length} active on storefront
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("media")}
            className={`rounded-2xl border p-4 text-left transition cursor-pointer ${
              activeTab === "media"
                ? "border-[#00AAFF] bg-white ring-2 ring-[#00AAFF]/20"
                : "border-[#E5E5E5] bg-white hover:border-[#BDBDBD]"
            }`}
          >
            <div className="flex items-center justify-between text-xs font-semibold text-[#757575]">
              <span>Image Library</span>
              <FolderOpen className="h-4 w-4 text-[#04E061]" />
            </div>
            <div className="mt-1 text-2xl font-extrabold text-[#000000] tabular-nums">
              {libraryImages.length}
            </div>
            <div className="mt-0.5 text-[11px] text-[#595959]">
              {unassignedCount} unassigned • ready to list
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("orders")}
            className={`rounded-2xl border p-4 text-left transition cursor-pointer ${
              activeTab === "orders"
                ? "border-[#00AAFF] bg-white ring-2 ring-[#00AAFF]/20"
                : "border-[#E5E5E5] bg-white hover:border-[#BDBDBD]"
            }`}
          >
            <div className="flex items-center justify-between text-xs font-semibold text-[#757575]">
              <span>Customer Orders</span>
              <ShoppingBag className="h-4 w-4 text-[#FF4053]" />
            </div>
            <div className="mt-1 text-2xl font-extrabold text-[#000000] tabular-nums">
              {orders.length}
            </div>
            <div className="mt-0.5 text-[11px] text-[#595959]">
              {orders.filter((o) => o.paymentStatus === "paid").length} paid •{" "}
              {orders.filter((o) => o.paymentStatus === "cod_confirmed").length} COD
            </div>
          </button>
        </div>

        {/* ================= TAB 1: PRODUCTS MANAGER ================= */}
        {activeTab === "products" && (
          <section className="rounded-2xl border border-[#E5E5E5] bg-white p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#757575]" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search title, SKU, or category..."
                  className="w-full rounded-xl bg-[#F2F1F0] py-2 pr-3 pl-9 text-xs sm:text-sm text-[#000000] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00AAFF]"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={catFilter}
                  onChange={(e) => setCatFilter(e.target.value)}
                  className="rounded-xl bg-[#F2F1F0] px-3 py-2 text-xs font-semibold text-[#000000]"
                >
                  <option value="all">All Categories ({products.length})</option>
                  {categories.map((c) => (
                    <option key={c.slug} value={c.slug}>
                      {c.shortLabel} ({products.filter((p) => p.category === c.slug).length})
                    </option>
                  ))}
                </select>

                <select
                  value={kindFilter}
                  onChange={(e) => setKindFilter(e.target.value as typeof kindFilter)}
                  className="rounded-xl bg-[#F2F1F0] px-3 py-2 text-xs font-semibold text-[#000000]"
                >
                  <option value="all">All Kinds</option>
                  <option value="accessory">Baby &amp; Gear</option>
                  <option value="wallpaper">Wallpapers &amp; Turf</option>
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#EFEFEF] text-[#757575]">
                    <th className="py-2.5 pr-3 font-semibold">Product</th>
                    <th className="py-2.5 px-2 font-semibold">Category</th>
                    <th className="py-2.5 px-2 font-semibold">Price (UGX)</th>
                    <th className="py-2.5 px-2 font-semibold">Stock</th>
                    <th className="py-2.5 px-2 font-semibold text-center">Featured</th>
                    <th className="py-2.5 pl-2 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F2F1F0]">
                  {filteredProducts.map((p) => {
                    const draft = inlineDrafts[p.id];
                    const priceVal = draft ? draft.priceUgx : String(p.priceUgx);
                    const stockVal = draft ? draft.stockQty : String(p.stockQty);
                    const catVal = draft ? draft.category : p.category;
                    const isDirty =
                      draft &&
                      (Number(draft.priceUgx) !== p.priceUgx ||
                        Number(draft.stockQty) !== p.stockQty ||
                        draft.category !== p.category);

                    return (
                      <tr key={p.id} className="hover:bg-[#FAFAFA]">
                        <td className="py-2.5 pr-3">
                          <div className="flex items-center gap-2.5 min-w-[230px]">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={p.images[0] || "/images/tiles/tile-all.webp?v=2"}
                              alt=""
                              className="h-12 w-12 shrink-0 rounded-xl object-cover bg-[#F2F1F0]"
                            />
                            <div className="min-w-0">
                              <div className="font-bold text-[#000000] line-clamp-1">
                                {p.title}
                              </div>
                              <div className="text-[11px] text-[#757575]">
                                {p.sku} • {p.images.length} photo{p.images.length === 1 ? "" : "s"} • /
                                {p.unitLabel}
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="py-2.5 px-2">
                          <select
                            value={catVal}
                            onChange={(e) =>
                              setInlineDrafts((prev) => ({
                                ...prev,
                                [p.id]: {
                                  priceUgx: priceVal,
                                  stockQty: stockVal,
                                  category: e.target.value,
                                },
                              }))
                            }
                            className="rounded-lg border border-[#E5E5E5] bg-white px-2 py-1.5 text-xs font-medium text-[#000000]"
                          >
                            {categories.map((c) => (
                              <option key={c.slug} value={c.slug}>
                                {c.shortLabel}
                              </option>
                            ))}
                          </select>
                        </td>

                        <td className="py-2.5 px-2">
                          <input
                            type="number"
                            min={0}
                            step={1000}
                            value={priceVal}
                            onChange={(e) =>
                              setInlineDrafts((prev) => ({
                                ...prev,
                                [p.id]: {
                                  priceUgx: e.target.value,
                                  stockQty: stockVal,
                                  category: catVal,
                                },
                              }))
                            }
                            className="w-28 rounded-lg border border-[#E5E5E5] bg-white px-2.5 py-1.5 font-bold text-[#000000] tabular-nums"
                          />
                        </td>

                        <td className="py-2.5 px-2">
                          <input
                            type="number"
                            min={0}
                            value={stockVal}
                            onChange={(e) =>
                              setInlineDrafts((prev) => ({
                                ...prev,
                                [p.id]: {
                                  priceUgx: priceVal,
                                  stockQty: e.target.value,
                                  category: catVal,
                                },
                              }))
                            }
                            className="w-18 rounded-lg border border-[#E5E5E5] bg-white px-2 py-1.5 font-semibold text-[#000000] tabular-nums"
                          />
                        </td>

                        <td className="py-2.5 px-2 text-center">
                          <button
                            type="button"
                            onClick={() => handleToggleFeatured(p)}
                            aria-label="Toggle featured"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg hover:bg-[#F2F1F0] cursor-pointer"
                          >
                            <Star
                              className={`h-4 w-4 ${
                                p.isFeatured
                                  ? "fill-[#FFB800] text-[#FFB800]"
                                  : "text-[#BDBDBD]"
                              }`}
                            />
                          </button>
                        </td>

                        <td className="py-2.5 pl-2 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {isDirty && (
                              <button
                                type="button"
                                disabled={savingRowId === p.id}
                                onClick={() => handleSaveInlineRow(p)}
                                className="inline-flex items-center gap-1 rounded-lg bg-[#04E061] px-2.5 py-1.5 text-[11px] font-bold text-[#000000] cursor-pointer"
                              >
                                {savingRowId === p.id ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Save className="h-3.5 w-3.5" />
                                )}
                                Save
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => openEditProduct(p)}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#F2F1F0] hover:bg-[#E5E5E5] px-2.5 py-1.5 font-semibold text-[#000000] cursor-pointer"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                              Edit
                            </button>

                            <button
                              type="button"
                              onClick={() => handleDeleteProduct(p)}
                              aria-label={`Delete ${p.title}`}
                              className="inline-flex items-center justify-center rounded-lg bg-[#F2F1F0] hover:bg-[#FFE0E4] hover:text-[#C91E32] p-1.5 text-[#595959] cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* ================= TAB 2: CATEGORIES MANAGER ================= */}
        {activeTab === "categories" && (
          <section className="rounded-2xl border border-[#E5E5E5] bg-white p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-[#000000]">
                  Storefront Categories &amp; Sections
                </h2>
                <p className="text-xs text-[#757575]">
                  Active categories appear automatically in the Avito top rubricator tiles and
                  dedicated homepage sections.
                </p>
              </div>
              <button
                type="button"
                onClick={openCreateCategory}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#00AAFF] hover:bg-[#0099F7] px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
              >
                <Plus className="h-4 w-4" /> Add Category
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {categories.map((cat) => {
                const itemCount = products.filter((p) => p.category === cat.slug).length;
                return (
                  <div
                    key={cat.id}
                    className={`flex flex-col justify-between rounded-2xl border p-3.5 ${
                      cat.isActive
                        ? "border-[#E5E5E5] bg-white"
                        : "border-dashed border-[#BDBDBD] bg-[#FAFAFA] opacity-70"
                    }`}
                  >
                    <div>
                      <div className="relative h-[86px] overflow-hidden rounded-xl bg-[#F2F1F0] p-3 mb-2.5">
                        <span className="relative z-10 block max-w-[60%] text-[13px] font-semibold leading-tight text-[#000000]">
                          {cat.shortLabel}
                        </span>
                        {cat.thumbUrl && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={cat.thumbUrl}
                            alt=""
                            className="absolute right-0 bottom-0 h-14 w-16 rounded-tl-xl object-cover"
                          />
                        )}
                      </div>
                      <h3 className="text-sm font-bold text-[#000000]">{cat.name}</h3>
                      <p className="text-xs text-[#757575] mt-0.5">{cat.subtitle || cat.slug}</p>
                      <div className="mt-2 flex items-center gap-2 text-[11px] font-semibold">
                        <span className="rounded bg-[#F2F1F0] px-2 py-0.5 text-[#292929]">
                          {itemCount} items
                        </span>
                        <span className="rounded bg-[#EAF7FF] px-2 py-0.5 text-[#006BB3] capitalize">
                          {cat.kind}
                        </span>
                        <span className="text-[#757575]">Order #{cat.sortOrder}</span>
                      </div>
                    </div>

                    <div className="mt-3 pt-2.5 border-t border-[#EFEFEF] flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => openEditCategory(cat)}
                        className="flex-1 inline-flex items-center justify-center gap-1 rounded-xl bg-[#F2F1F0] hover:bg-[#E5E5E5] py-1.5 text-xs font-semibold text-[#000000] cursor-pointer"
                      >
                        <Edit3 className="h-3.5 w-3.5" /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteCategory(cat)}
                        className="inline-flex items-center justify-center rounded-xl bg-[#F2F1F0] hover:bg-[#FFE0E4] hover:text-[#C91E32] p-1.5 text-[#595959] cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* ================= TAB 3: PRODUCT IMAGES FOLDER LIBRARY ================= */}
        {activeTab === "media" && (
          <section className="rounded-2xl border border-[#E5E5E5] bg-white p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-[#000000]">
                  Product Image Library ({libraryImages.length} photos)
                </h2>
                <p className="text-xs text-[#757575]">
                  Upload new product photos (auto-optimized to WebP) or select any image below to
                  publish a new product.
                </p>
              </div>

              <label className="inline-flex items-center gap-1.5 rounded-xl bg-[#00AAFF] hover:bg-[#0099F7] px-3.5 py-2 text-xs font-bold text-white cursor-pointer">
                {uploadingPhoto ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Upload className="h-4 w-4" />
                )}
                Upload Photos to Folder
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={(e) => handleUploadFiles(e.target.files, "library")}
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex rounded-xl bg-[#F2F1F0] p-1">
                {(
                  [
                    { id: "all", label: `All (${libraryImages.length})` },
                    { id: "unassigned", label: `Unassigned (${unassignedCount})` },
                    {
                      id: "assigned",
                      label: `Assigned (${libraryImages.length - unassignedCount})`,
                    },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setMediaFilter(t.id)}
                    className={`rounded-lg px-3 py-1 text-xs font-semibold cursor-pointer ${
                      mediaFilter === t.id ? "bg-white text-[#000000] shadow-2xs" : "text-[#595959]"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <input
                type="search"
                value={mediaSearch}
                onChange={(e) => setMediaSearch(e.target.value)}
                placeholder="Filter by filename (e.g. 161.jpeg)..."
                className="rounded-xl bg-[#F2F1F0] px-3 py-1.5 text-xs text-[#000000] focus:outline-none focus:ring-2 focus:ring-[#00AAFF]"
              />
            </div>

            {loadingMedia ? (
              <div className="py-12 text-center text-xs text-[#757575]">
                Scanning product images folder...
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-2.5">
                {filteredLibrary.map((img) => (
                  <div
                    key={img.url}
                    className="group relative flex flex-col overflow-hidden rounded-xl border border-[#E5E5E5] bg-[#FAFAFA]"
                  >
                    <div className="relative aspect-square w-full bg-[#F2F1F0]">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={`${img.url}${img.source === "folder" ? "?w=320" : ""}`}
                        alt={img.name}
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                      <span
                        className={`absolute top-1.5 right-1.5 rounded px-1.5 py-0.5 text-[9px] font-bold ${
                          img.isAssigned
                            ? "bg-black/65 text-white"
                            : "bg-[#04E061] text-[#000000]"
                        }`}
                      >
                        {img.isAssigned ? "Listed" : "Unassigned"}
                      </span>
                    </div>
                    <div className="p-1.5 flex items-center justify-between gap-1">
                      <span className="truncate text-[10px] font-medium text-[#595959]">
                        {img.name}
                      </span>
                      <button
                        type="button"
                        onClick={() => openCreateProduct(img.url)}
                        title="Create product with this photo"
                        className="shrink-0 rounded bg-[#EAF7FF] hover:bg-[#00AAFF] hover:text-white px-1.5 py-0.5 text-[10px] font-bold text-[#006BB3] transition cursor-pointer"
                      >
                        + List
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* ================= TAB 4: ORDERS MANAGER ================= */}
        {activeTab === "orders" && (
          <section className="rounded-2xl border border-[#E5E5E5] bg-white p-4 space-y-4">
            <h2 className="text-base font-bold text-[#000000]">
              Customer Orders ({orders.length})
            </h2>

            {orders.length === 0 ? (
              <p className="rounded-xl bg-[#F2F1F0] p-8 text-center text-xs text-[#595959]">
                No orders placed yet. Orders from Mobile Money, Card, and Cash on Delivery appear
                here automatically.
              </p>
            ) : (
              <div className="space-y-3">
                {orders.map((ord) => {
                  const cleanDigits = ord.customerPhone.replace(/\D/g, "");
                  return (
                    <div
                      key={ord.id}
                      className="rounded-2xl border border-[#E5E5E5] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-extrabold text-sm text-[#000000]">
                            {ord.orderRef}
                          </span>
                          <span className="font-bold text-[#006BB3]">
                            {formatUgx(ord.totalUgx)}
                          </span>
                          <span className="text-[#757575]">
                            • {PAYMENT_METHOD_LABELS[ord.paymentMethod]}
                          </span>
                        </div>
                        <div className="text-[#292929]">
                          <strong>{ord.customerName}</strong> ({ord.customerPhone}) —{" "}
                          {ord.deliveryZoneName}: {ord.deliveryAddress}
                        </div>
                        <div className="text-[11px] text-[#757575]">
                          {ord.items.map((it) => `${it.quantity}× ${it.title}`).join(" | ")}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <select
                          value={ord.paymentStatus}
                          onChange={(e) =>
                            handleOrderStatusChange(ord.orderRef, e.target.value as PaymentStatus)
                          }
                          className="rounded-xl border border-[#E5E5E5] bg-[#F2F1F0] px-2.5 py-1.5 text-xs font-bold text-[#000000]"
                        >
                          <option value="awaiting_webhook">Awaiting MoMo/Webhook</option>
                          <option value="paid">Paid &amp; Verified</option>
                          <option value="cod_confirmed">COD Confirmed</option>
                          <option value="failed">Failed / Cancelled</option>
                        </select>

                        {cleanDigits && (
                          <a
                            href={`https://wa.me/${cleanDigits}?text=${encodeURIComponent(
                              `Hello ${ord.customerName}, this is Wallpaper King and Kids Store regarding your order ${ord.orderRef} (${formatUgx(
                                ord.totalUgx
                              )}).`
                            )}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-xl bg-[#04E061] px-3 py-1.5 font-bold text-[#000000]"
                          >
                            <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </main>

      {/* ================= PRODUCT CREATE / EDIT MODAL ================= */}
      {productModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4">
          <div className="max-h-[94vh] w-full max-w-3xl overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-white shadow-2xl">
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[#EFEFEF] bg-white px-5 py-3.5">
              <h3 className="text-base font-bold text-[#000000]">
                {editingProductId ? "Edit Product" : "Add New Product"}
              </h3>
              <button
                type="button"
                onClick={() => setProductModalOpen(false)}
                className="rounded-full bg-[#F2F1F0] p-2 text-[#292929] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveProductModal} className="p-5 space-y-4 text-xs">
              {productModalError && (
                <div className="rounded-xl border border-[#FF4053]/30 bg-[#FFF0F2] px-3.5 py-2.5 text-xs font-semibold text-[#C91E32]">
                  {productModalError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block font-bold text-[#292929] mb-1">Product Title *</label>
                  <input
                    required
                    type="text"
                    value={pTitle}
                    onChange={(e) => setPTitle(e.target.value)}
                    placeholder="e.g. Sunnozy 5-Pack Cotton Baby Bodysuits"
                    className="w-full rounded-xl border border-[#E5E5E5] px-3 py-2 text-sm font-medium text-[#000000]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#292929] mb-1">SKU (auto if blank)</label>
                  <input
                    type="text"
                    value={pSku}
                    onChange={(e) => setPSku(e.target.value)}
                    placeholder="KV-BC-120"
                    className="w-full rounded-xl border border-[#E5E5E5] px-3 py-2 text-sm font-medium text-[#000000]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-[#292929] mb-1">Short Subtitle</label>
                <input
                  type="text"
                  value={pSubtitle}
                  onChange={(e) => setPSubtitle(e.target.value)}
                  placeholder="e.g. 100% combed cotton • Snap closures • 0–24m"
                  className="w-full rounded-xl border border-[#E5E5E5] px-3 py-2 text-[#000000]"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block font-bold text-[#292929] mb-1">Product Type</label>
                  <select
                    value={pKind}
                    onChange={(e) => {
                      const nextKind = e.target.value as ProductKind;
                      setPKind(nextKind);
                      if (nextKind === "wallpaper" && (pUnit === "piece" || pUnit === "set")) {
                        setPUnit("roll");
                      } else if (nextKind === "accessory" && pUnit === "roll") {
                        setPUnit("piece");
                      }
                      const curCatObj = categories.find((c) => c.slug === pCategory);
                      if (!curCatObj || curCatObj.kind !== nextKind) {
                        const firstMatch = categories.find((c) => c.kind === nextKind);
                        if (firstMatch) setPCategory(firstMatch.slug);
                      }
                    }}
                    className="w-full rounded-xl border border-[#E5E5E5] px-2.5 py-2 font-semibold text-[#000000]"
                  >
                    <option value="accessory">Baby / Accessory / Gear</option>
                    <option value="wallpaper">Wallpaper / Panel / Turf</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-[#292929] mb-1">Category *</label>
                  <select
                    value={pCategory}
                    onChange={(e) => {
                      const slug = e.target.value;
                      setPCategory(slug);
                      const matched = categories.find((c) => c.slug === slug);
                      if (matched) setPKind(matched.kind);
                    }}
                    className="w-full rounded-xl border border-[#E5E5E5] px-2.5 py-2 font-semibold text-[#000000]"
                  >
                    {categories.map((c) => (
                      <option key={c.slug} value={c.slug}>
                        {c.shortLabel}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-[#292929] mb-1">Price (UGX) *</label>
                  <input
                    required
                    type="number"
                    min={0}
                    step={500}
                    value={pPrice}
                    onChange={(e) => setPPrice(e.target.value)}
                    className="w-full rounded-xl border border-[#E5E5E5] px-3 py-2 font-bold text-[#000000]"
                  />
                </div>

                <div>
                  <label className="block font-bold text-[#292929] mb-1">Compare Price (UGX)</label>
                  <input
                    type="number"
                    min={0}
                    step={500}
                    value={pCompareAt}
                    onChange={(e) => setPCompareAt(e.target.value)}
                    placeholder="Optional"
                    className="w-full rounded-xl border border-[#E5E5E5] px-3 py-2 text-[#000000]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-[#292929] mb-1">Unit Label</label>
                  <input
                    type="text"
                    value={pUnit}
                    onChange={(e) => setPUnit(e.target.value)}
                    placeholder="roll, 5-pack, sheet, m²..."
                    className="w-full rounded-xl border border-[#E5E5E5] px-3 py-2 text-[#000000]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#292929] mb-1">Stock Qty</label>
                  <input
                    type="number"
                    min={0}
                    value={pStock}
                    onChange={(e) => setPStock(e.target.value)}
                    className="w-full rounded-xl border border-[#E5E5E5] px-3 py-2 font-bold text-[#000000]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#292929] mb-1">Location Tag</label>
                  <input
                    type="text"
                    value={pLocation}
                    onChange={(e) => setPLocation(e.target.value)}
                    className="w-full rounded-xl border border-[#E5E5E5] px-3 py-2 text-[#000000]"
                  />
                </div>
              </div>

              {/* Featured Toggle */}
              <div className="flex items-center justify-between rounded-xl bg-[#F7F7F7] px-3.5 py-2.5">
                <span className="text-xs font-medium text-[#595959]">
                  Highlight on Storefront Homepage
                </span>
                <label className="inline-flex items-center gap-2 font-bold text-[#000000] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pFeatured}
                    onChange={(e) => setPFeatured(e.target.checked)}
                    className="h-4 w-4 accent-[#00AAFF]"
                  />
                  Show in &ldquo;Recommended for you&rdquo;
                </label>
              </div>

              {/* Conditional Wallpaper / Panel / Turf Specs */}
              {pKind === "wallpaper" && (
                <div className="rounded-xl border border-[#00AAFF]/30 bg-[#F4FAFF] p-3.5 space-y-2.5">
                  <div className="font-bold text-[#006BB3]">
                    Roll / Panel Calculator Dimensions
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div>
                      <label className="block text-[11px] text-[#595959] mb-0.5">Width (m)</label>
                      <input
                        type="number"
                        step="0.01"
                        value={pWpSpecs.rollWidthM}
                        onChange={(e) =>
                          setPWpSpecs({ ...pWpSpecs, rollWidthM: Number(e.target.value) || 0.53 })
                        }
                        className="w-full rounded-lg border border-[#E5E5E5] bg-white px-2.5 py-1.5 font-bold"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#595959] mb-0.5">Length (m)</label>
                      <input
                        type="number"
                        step="0.01"
                        value={pWpSpecs.rollLengthM}
                        onChange={(e) =>
                          setPWpSpecs({ ...pWpSpecs, rollLengthM: Number(e.target.value) || 10 })
                        }
                        className="w-full rounded-lg border border-[#E5E5E5] bg-white px-2.5 py-1.5 font-bold"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#595959] mb-0.5">Repeat (cm)</label>
                      <input
                        type="number"
                        step="0.5"
                        value={pWpSpecs.patternRepeatCm}
                        onChange={(e) =>
                          setPWpSpecs({
                            ...pWpSpecs,
                            patternRepeatCm: Number(e.target.value) || 0,
                          })
                        }
                        className="w-full rounded-lg border border-[#E5E5E5] bg-white px-2.5 py-1.5 font-bold"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#595959] mb-0.5">Application</label>
                      <select
                        value={pWpSpecs.application}
                        onChange={(e) =>
                          setPWpSpecs({
                            ...pWpSpecs,
                            application: e.target.value as WallpaperSpecs["application"],
                          })
                        }
                        className="w-full rounded-lg border border-[#E5E5E5] bg-white px-2 py-1.5 font-semibold"
                      >
                        <option value="peel-and-stick">Peel &amp; Stick</option>
                        <option value="paste-the-wall">Paste the Wall</option>
                      </select>
                    </div>
                  </div>
                </div>
              )}

              <div>
                <label className="block font-bold text-[#292929] mb-1">Description</label>
                <textarea
                  rows={3}
                  value={pDesc}
                  onChange={(e) => setPDesc(e.target.value)}
                  placeholder="Describe material, washability, sizing, and delivery..."
                  className="w-full rounded-xl border border-[#E5E5E5] p-3 text-[#000000]"
                />
              </div>

              <div>
                <label className="block font-bold text-[#292929] mb-1">
                  Badges (comma-separated)
                </label>
                <input
                  type="text"
                  value={pBadges}
                  onChange={(e) => setPBadges(e.target.value)}
                  className="w-full rounded-xl border border-[#E5E5E5] px-3 py-2 text-[#000000]"
                />
              </div>

              {/* Product Images Manager */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-[#292929]">
                    Product Photos ({pImages.length}) — First photo is main card cover
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setPickerTarget("product");
                        setImagePickerOpen(true);
                      }}
                      className="inline-flex items-center gap-1 rounded-xl bg-[#EAF7FF] hover:bg-[#D5EEFF] px-3 py-1.5 font-bold text-[#006BB3] cursor-pointer"
                    >
                      <FolderOpen className="h-3.5 w-3.5" /> Pick from Folder
                    </button>

                    <label className="inline-flex items-center gap-1 rounded-xl bg-[#292929] hover:bg-black px-3 py-1.5 font-bold text-white cursor-pointer">
                      {uploadingPhoto ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <ImagePlus className="h-3.5 w-3.5" />
                      )}
                      Upload New
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        className="hidden"
                        onChange={(e) => handleUploadFiles(e.target.files, "product")}
                      />
                    </label>
                  </div>
                </div>

                {pImages.length === 0 ? (
                  <div className="rounded-xl border-2 border-dashed border-[#E5E5E5] p-6 text-center text-[#757575]">
                    No photos attached yet. Click &ldquo;Pick from Folder&rdquo; or &ldquo;Upload
                    New&rdquo;.
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2.5">
                    {pImages.map((url, idx) => (
                      <div
                        key={`${url}-${idx}`}
                        className="relative h-22 w-22 overflow-hidden rounded-xl border border-[#E5E5E5] bg-[#F2F1F0]"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={url} alt="" className="h-full w-full object-cover" />
                        {idx === 0 ? (
                          <span className="absolute top-1 left-1 rounded bg-[#00AAFF] px-1.5 py-0.5 text-[9px] font-bold text-white">
                            Cover
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              setPImages((prev) => [
                                prev[idx],
                                ...prev.filter((_, i) => i !== idx),
                              ])
                            }
                            className="absolute bottom-1 left-1 rounded bg-black/75 px-1.5 py-0.5 text-[9px] font-semibold text-white cursor-pointer"
                          >
                            Set Cover
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setPImages((prev) => prev.filter((_, i) => i !== idx))}
                          className="absolute top-1 right-1 rounded-full bg-black/70 p-1 text-white hover:bg-[#FF4053] cursor-pointer"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#EFEFEF]">
                <button
                  type="button"
                  onClick={() => setProductModalOpen(false)}
                  className="rounded-xl bg-[#F2F1F0] px-4 py-2.5 font-semibold text-[#292929] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingProduct}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#00AAFF] hover:bg-[#0099F7] px-5 py-2.5 font-bold text-white cursor-pointer"
                >
                  {savingProduct ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Check className="h-4 w-4" />
                  )}
                  {editingProductId ? "Save Changes" : "Publish Product"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= CATEGORY CREATE / EDIT MODAL ================= */}
      {catModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#000000]">
                {editingCatId ? "Edit Category" : "Create New Category"}
              </h3>
              <button
                type="button"
                onClick={() => setCatModalOpen(false)}
                className="rounded-full bg-[#F2F1F0] p-2 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveCategory} className="space-y-3">
              <div>
                <label className="block font-bold mb-1">Full Section Heading *</label>
                <input
                  required
                  type="text"
                  value={cName}
                  onChange={(e) => setCName(e.target.value)}
                  placeholder="e.g. Kids' Shoes & Sandals"
                  className="w-full rounded-xl border border-[#E5E5E5] px-3 py-2 text-sm text-[#000000]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-bold mb-1">Avito Tile Short Label *</label>
                  <input
                    required
                    type="text"
                    value={cShortLabel}
                    onChange={(e) => setCShortLabel(e.target.value)}
                    placeholder="e.g. Kids Shoes"
                    className="w-full rounded-xl border border-[#E5E5E5] px-3 py-2 text-[#000000]"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">Product Kind</label>
                  <select
                    value={cKind}
                    onChange={(e) => setCKind(e.target.value as ProductKind)}
                    className="w-full rounded-xl border border-[#E5E5E5] px-2.5 py-2 font-semibold text-[#000000]"
                  >
                    <option value="accessory">Baby / Accessory</option>
                    <option value="wallpaper">Wallpaper / Turf</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold mb-1">Section Subtitle</label>
                <input
                  type="text"
                  value={cSubtitle}
                  onChange={(e) => setCSubtitle(e.target.value)}
                  placeholder="e.g. Sneakers, school shoes & soft soles"
                  className="w-full rounded-xl border border-[#E5E5E5] px-3 py-2 text-[#000000]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5 items-end">
                <div>
                  <label className="block font-bold mb-1">Display Order</label>
                  <input
                    type="number"
                    value={cSortOrder}
                    onChange={(e) => setCSortOrder(e.target.value)}
                    className="w-full rounded-xl border border-[#E5E5E5] px-3 py-2 font-bold text-[#000000]"
                  />
                </div>
                <label className="inline-flex items-center gap-2 py-2 font-bold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cIsActive}
                    onChange={(e) => setCIsActive(e.target.checked)}
                    className="h-4 w-4 accent-[#00AAFF]"
                  />
                  Visible on Storefront
                </label>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold">Tile Thumbnail</span>
                  <button
                    type="button"
                    onClick={() => {
                      setPickerTarget("category");
                      setImagePickerOpen(true);
                    }}
                    className="text-[#006BB3] font-bold hover:underline cursor-pointer"
                  >
                    Choose from Folder →
                  </button>
                </div>
                <input
                  type="text"
                  value={cThumbUrl}
                  onChange={(e) => setCThumbUrl(e.target.value)}
                  className="w-full rounded-xl border border-[#E5E5E5] px-3 py-2 text-[#000000]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCatModalOpen(false)}
                  className="rounded-xl bg-[#F2F1F0] px-4 py-2 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingCat}
                  className="rounded-xl bg-[#00AAFF] px-4 py-2 font-bold text-white cursor-pointer"
                >
                  {savingCat ? "Saving..." : "Save Category"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= VISUAL FOLDER IMAGE PICKER MODAL ================= */}
      {imagePickerOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4">
          <div className="max-h-[88vh] w-full max-w-4xl flex flex-col rounded-2xl bg-white shadow-2xl">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFEFEF] px-5 py-3.5">
              <div>
                <h4 className="text-sm font-bold text-[#000000]">
                  Select Product Photo from Library
                </h4>
                <p className="text-[11px] text-[#757575]">
                  Click any photo to attach it immediately
                </p>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="search"
                  value={pickerSearch}
                  onChange={(e) => setPickerSearch(e.target.value)}
                  placeholder="Search e.g. 208.jpeg..."
                  className="rounded-xl bg-[#F2F1F0] px-3 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={() => setImagePickerOpen(false)}
                  className="rounded-full bg-[#F2F1F0] p-2 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 grid grid-cols-3 sm:grid-cols-5 md:grid-cols-7 gap-2.5">
              {pickerImages.map((img) => {
                const alreadySelected =
                  pickerTarget === "product"
                    ? pImages.includes(img.url)
                    : cThumbUrl === img.url;
                return (
                  <button
                    key={img.url}
                    type="button"
                    onClick={() => {
                      if (pickerTarget === "product") {
                        setPImages((prev) =>
                          prev.includes(img.url) ? prev : [...prev, img.url]
                        );
                      } else {
                        setCThumbUrl(img.url);
                        setImagePickerOpen(false);
                      }
                    }}
                    className={`relative flex flex-col overflow-hidden rounded-xl border text-left cursor-pointer ${
                      alreadySelected
                        ? "border-[#00AAFF] ring-2 ring-[#00AAFF]"
                        : "border-[#E5E5E5] hover:border-[#00AAFF]"
                    }`}
                  >
                    <div className="aspect-square w-full bg-[#F2F1F0]">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={`${img.url}${img.source === "folder" ? "?w=280" : ""}`}
                        alt={img.name}
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <span className="truncate p-1 text-[10px] font-medium text-[#292929]">
                      {img.name}
                    </span>
                    {alreadySelected && (
                      <span className="absolute top-1 right-1 flex h-5 w-5 items-center justify-center rounded-full bg-[#00AAFF] text-white">
                        <Check className="h-3 w-3" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {pickerTarget === "product" && (
              <div className="border-t border-[#EFEFEF] px-5 py-3 flex items-center justify-between text-xs">
                <span className="font-semibold text-[#595959]">
                  {pImages.length} photo(s) attached to product
                </span>
                <button
                  type="button"
                  onClick={() => setImagePickerOpen(false)}
                  className="rounded-xl bg-[#00AAFF] px-4 py-2 font-bold text-white cursor-pointer"
                >
                  Done Selecting
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed bottom-6 left-1/2 z-[70] -translate-x-1/2 rounded-full bg-[#292929] px-4 py-2 text-xs font-bold text-white shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}
