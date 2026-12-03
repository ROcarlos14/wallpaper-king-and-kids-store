"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Bell,
  Check,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  Heart,
  Loader2,
  LogOut,
  Mail,
  MapPin,
  Package,
  Phone,
  Settings,
  ShieldCheck,
  Sparkles,
  User,
  X,
} from "lucide-react";
import {
  CategoryRecord,
  DeliveryZone,
  InteriorStylePreference,
  OrderRecord,
  PaymentMethod,
  UserAccount,
  UserPreferences,
} from "@/lib/types";
import { formatUgx, PAYMENT_METHOD_LABELS } from "@/lib/uganda";

interface AccountPreferencesModalProps {
  open: boolean;
  user: UserAccount | null;
  categories: CategoryRecord[];
  zones: DeliveryZone[];
  onClose: () => void;
  onUserUpdated: (user: UserAccount) => void;
  onSignedOut: () => void;
}

const INTERIOR_STYLES: { id: InteriorStylePreference; label: string; desc: string }[] = [
  {
    id: "modern-luxury",
    label: "Modern & Luxury",
    desc: "Art-Deco, Damask & Marble finishes",
  },
  {
    id: "kids-nursery",
    label: "Kids & Nursery",
    desc: "Playful prints, baby gear & bedding",
  },
  {
    id: "natural-wood-brick",
    label: "3D Brick & Wood",
    desc: "Acoustic slats & cushion foam panels",
  },
  {
    id: "outdoor-turf",
    label: "Scenery & Turf",
    desc: "3D nature murals & artificial grass",
  },
];

export function AccountPreferencesModal({
  open,
  user,
  categories,
  zones,
  onClose,
  onUserUpdated,
  onSignedOut,
}: AccountPreferencesModalProps) {
  const [tab, setTab] = useState<"preferences" | "profile" | "orders">("preferences");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [prefs, setPrefs] = useState<UserPreferences | null>(null);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !user) return;
    setName(user.name);
    setPhone(user.phone || "");
    setPrefs(user.preferences);
    setError(null);

    fetch("/api/auth/me", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.orders) setOrders(data.orders);
      })
      .catch(() => {});
  }, [open, user]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open || !user || !prefs) return null;

  const toggleFavoriteCategory = (slug: string) => {
    setPrefs((prev) => {
      if (!prev) return prev;
      const exists = prev.favoriteCategories.includes(slug);
      return {
        ...prev,
        favoriteCategories: exists
          ? prev.favoriteCategories.filter((s) => s !== slug)
          : [...prev.favoriteCategories, slug],
      };
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSavedNotice(false);
    try {
      const res = await fetch("/api/auth/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          phone: phone.trim(),
          preferences: prefs,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not save preferences");
      onUserUpdated(data.user);
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2400);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save preferences");
    } finally {
      setSaving(false);
    }
  };

  const handleSignOut = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    onSignedOut();
    onClose();
  };

  const initials = user.name
    .split(" ")
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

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
        aria-labelledby="account-prefs-title"
        className="animate-avito-modal max-h-[92vh] w-full max-w-xl flex flex-col overflow-hidden rounded-t-2xl sm:rounded-2xl border border-[#E2E8F0] bg-white shadow-2xl"
      >
        {/* Top Profile Banner */}
        <div className="flex items-center justify-between gap-3 border-b border-[#F1F5F9] bg-[#F8FAFC] px-5 py-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#0F172A] text-sm font-bold text-white">
              {initials || "U"}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2
                  id="account-prefs-title"
                  className="truncate text-base font-bold text-[#0F172A]"
                >
                  {user.name}
                </h2>
                {user.role === "admin" && (
                  <span className="rounded-md bg-[#00AAFF] px-2 py-0.5 text-[10px] font-bold text-white">
                    Admin
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B]">
                <span className="truncate">{user.email}</span>
                {user.emailVerified && (
                  <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#027A32]">
                    <CheckCircle2 className="h-3 w-3" /> Verified
                  </span>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close account modal"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white border border-[#E2E8F0] text-[#334155] hover:bg-[#F1F5F9] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Admin Shortcut Banner when signed in as Admin */}
        {user.role === "admin" && (
          <div className="flex items-center justify-between gap-3 bg-[#EAF7FF] border-b border-[#BAE6FD] px-5 py-2.5 text-xs">
            <span className="font-semibold text-[#0369A1]">
              Signed in with Store Administrator privileges
            </span>
            <Link
              href="/admin"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] hover:bg-[#0284C7] px-3 py-1.5 font-bold text-white transition"
            >
              <Settings className="h-3.5 w-3.5" />
              Open Store Manager
              <ExternalLink className="h-3 w-3" />
            </Link>
          </div>
        )}

        {/* Section Tabs */}
        <div className="flex border-b border-[#F1F5F9] px-5 pt-2 gap-4 text-xs font-bold">
          {(
            [
              { id: "preferences", label: "Personal Preferences", icon: Sparkles },
              { id: "profile", label: "Account Details", icon: User },
              { id: "orders", label: `My Orders (${orders.length})`, icon: Package },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-1.5 border-b-2 pb-2.5 pt-1 transition cursor-pointer ${
                  active
                    ? "border-[#00AAFF] text-[#0F172A]"
                    : "border-transparent text-[#64748B] hover:text-[#0F172A]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 text-xs">
          {error && (
            <div className="mb-4 rounded-xl border border-[#FF4053]/25 bg-[#FFF0F2] px-3.5 py-2.5 font-semibold text-[#C91E32]">
              {error}
            </div>
          )}

          {savedNotice && (
            <div className="mb-4 flex items-center gap-1.5 rounded-xl bg-[#EAFBF0] border border-[#027A32]/20 px-3.5 py-2.5 font-semibold text-[#027A32]">
              <Check className="h-4 w-4" />
              Personal preferences saved and applied to your storefront!
            </div>
          )}

          {/* TAB 1: PERSONAL SHOPPING PREFERENCES */}
          {tab === "preferences" && (
            <form id="prefs-form" onSubmit={handleSave} className="space-y-4">
              {/* Preferred Delivery Zone + Address */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="flex items-center gap-1 font-bold text-[#0F172A] mb-1">
                    <MapPin className="h-3.5 w-3.5 text-[#0284C7]" />
                    Preferred Delivery Area
                  </label>
                  <select
                    value={prefs.preferredZoneId}
                    onChange={(e) =>
                      setPrefs({ ...prefs, preferredZoneId: e.target.value })
                    }
                    className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 font-medium text-[#0F172A] focus:border-[#00AAFF] focus:bg-white focus:outline-none"
                  >
                    {zones.map((z) => (
                      <option key={z.id} value={z.id}>
                        {z.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="flex items-center gap-1 font-bold text-[#0F172A] mb-1">
                    <CreditCard className="h-3.5 w-3.5 text-[#0284C7]" />
                    Preferred Payment Method
                  </label>
                  <select
                    value={prefs.preferredPaymentMethod}
                    onChange={(e) =>
                      setPrefs({
                        ...prefs,
                        preferredPaymentMethod: e.target.value as PaymentMethod,
                      })
                    }
                    className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 font-medium text-[#0F172A] focus:border-[#00AAFF] focus:bg-white focus:outline-none"
                  >
                    {(Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[]).map((m) => (
                      <option key={m} value={m}>
                        {PAYMENT_METHOD_LABELS[m]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-[#0F172A] mb-1">
                  Default Delivery Landmark / Street Address
                </label>
                <input
                  type="text"
                  value={prefs.defaultAddress}
                  onChange={(e) =>
                    setPrefs({ ...prefs, defaultAddress: e.target.value })
                  }
                  placeholder="e.g. Plot 14 Kampala Rd near French Plaza, or Ntinda Stretcher"
                  className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-[#0F172A] focus:border-[#00AAFF] focus:bg-white focus:outline-none"
                />
              </div>

              {/* Favorite Categories */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="font-bold text-[#0F172A]">
                    Favorite Categories (Personalizes Homepage Recommendations)
                  </span>
                  <span className="text-[11px] text-[#64748B]">
                    {prefs.favoriteCategories.length} selected
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {categories.map((cat) => {
                    const active = prefs.favoriteCategories.includes(cat.slug);
                    return (
                      <button
                        key={cat.slug}
                        type="button"
                        onClick={() => toggleFavoriteCategory(cat.slug)}
                        className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                          active
                            ? "bg-[#0F172A] text-white"
                            : "bg-[#F1F5F9] text-[#334155] hover:bg-[#E2E8F0]"
                        }`}
                      >
                        {active && <Check className="h-3 w-3 text-[#38BDF8]" />}
                        <span>{cat.shortLabel || cat.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Interior & Decor Style Preference */}
              <div>
                <span className="block font-bold text-[#0F172A] mb-1.5">
                  Preferred Room &amp; Product Focus
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {INTERIOR_STYLES.map((st) => {
                    const selected = prefs.interiorStyle === st.id;
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => setPrefs({ ...prefs, interiorStyle: st.id })}
                        className={`rounded-xl border p-2.5 text-left transition cursor-pointer ${
                          selected
                            ? "border-[#00AAFF] bg-[#F0F9FF] ring-1 ring-[#00AAFF]"
                            : "border-[#E2E8F0] bg-white hover:bg-[#F8FAFC]"
                        }`}
                      >
                        <div className="font-bold text-[#0F172A]">{st.label}</div>
                        <div className="text-[11px] text-[#64748B] mt-0.5">{st.desc}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Notification Toggles */}
              <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 space-y-2">
                <div className="flex items-center gap-1.5 font-bold text-[#0F172A]">
                  <Bell className="h-3.5 w-3.5 text-[#0284C7]" />
                  <span>Communication Preferences</span>
                </div>
                <label className="flex items-center justify-between cursor-pointer">
                  <span className="text-[#334155]">
                    WhatsApp order dispatch &amp; restock updates
                  </span>
                  <input
                    type="checkbox"
                    checked={prefs.whatsappUpdates}
                    onChange={(e) =>
                      setPrefs({ ...prefs, whatsappUpdates: e.target.checked })
                    }
                    className="h-4 w-4 accent-[#00AAFF]"
                  />
                </label>
                <label className="flex items-center justify-between cursor-pointer">
                  <span className="text-[#334155]">
                    Email seasonal bundle offers &amp; new wallpaper arrivals
                  </span>
                  <input
                    type="checkbox"
                    checked={prefs.emailUpdates}
                    onChange={(e) =>
                      setPrefs({ ...prefs, emailUpdates: e.target.checked })
                    }
                    className="h-4 w-4 accent-[#00AAFF]"
                  />
                </label>
              </div>
            </form>
          )}

          {/* TAB 2: PROFILE DETAILS */}
          {tab === "profile" && (
            <form id="prefs-form" onSubmit={handleSave} className="space-y-3.5">
              <div>
                <label className="block font-bold text-[#0F172A] mb-1">Full Name</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-sm text-[#0F172A] focus:border-[#00AAFF] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="flex items-center justify-between font-bold text-[#0F172A] mb-1">
                  <span className="inline-flex items-center gap-1">
                    <Mail className="h-3.5 w-3.5 text-[#0284C7]" /> Email Address
                  </span>
                  {user.emailVerified && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#027A32]">
                      <ShieldCheck className="h-3.5 w-3.5" /> Verified
                    </span>
                  )}
                </label>
                <input
                  type="email"
                  disabled
                  value={user.email}
                  className="w-full rounded-xl border border-[#E2E8F0] bg-[#F1F5F9] px-3 py-2 text-sm text-[#64748B]"
                />
              </div>

              <div>
                <label className="flex items-center justify-between font-bold text-[#0F172A] mb-1">
                  <span className="inline-flex items-center gap-1">
                    <Phone className="h-3.5 w-3.5 text-[#027A32]" /> Phone Number
                  </span>
                  {user.phoneVerified && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#027A32]">
                      <ShieldCheck className="h-3.5 w-3.5" /> Verified
                    </span>
                  )}
                </label>
                <input
                  type="tel"
                  value={phone}
                  disabled={user.phoneVerified}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+256 708 272385"
                  className={`w-full rounded-xl border px-3 py-2 text-sm ${
                    user.phoneVerified
                      ? "border-[#E2E8F0] bg-[#F1F5F9] text-[#64748B]"
                      : "border-[#CBD5E1] bg-[#F8FAFC] text-[#0F172A] focus:border-[#00AAFF] focus:bg-white focus:outline-none"
                  }`}
                />
              </div>

              <div className="flex items-center justify-between rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] px-3.5 py-2.5">
                <span className="inline-flex items-center gap-1.5 font-semibold text-[#334155]">
                  <Heart className="h-3.5 w-3.5 text-[#FF4053] fill-[#FF4053]" />
                  Saved Wishlist Items
                </span>
                <span className="font-bold text-[#0F172A]">
                  {prefs.savedProductIds.length} items synced
                </span>
              </div>
            </form>
          )}

          {/* TAB 3: MY ORDERS */}
          {tab === "orders" && (
            <div className="space-y-2.5">
              {orders.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#CBD5E1] p-8 text-center space-y-1.5">
                  <Package className="mx-auto h-6 w-6 text-[#94A3B8]" />
                  <div className="font-bold text-[#0F172A]">No orders placed yet</div>
                  <p className="text-[#64748B]">
                    Orders placed with your phone number ({user.phone || "once added"}) appear here
                    automatically.
                  </p>
                </div>
              ) : (
                orders.map((ord) => (
                  <div
                    key={ord.id}
                    className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 space-y-1.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-extrabold text-[#0F172A]">{ord.orderRef}</span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                          ord.paymentStatus === "paid"
                            ? "bg-[#EAFBF0] text-[#027A32]"
                            : ord.paymentStatus === "cod_confirmed"
                            ? "bg-[#EAF7FF] text-[#0284C7]"
                            : "bg-[#FFF6DB] text-[#9A6700]"
                        }`}
                      >
                        {ord.paymentStatus === "paid"
                          ? "Paid"
                          : ord.paymentStatus === "cod_confirmed"
                          ? "COD Confirmed"
                          : "Awaiting Payment"}
                      </span>
                    </div>
                    <div className="text-[#475569]">
                      {ord.items.length} item{ord.items.length === 1 ? "" : "s"} &bull;{" "}
                      <strong>{formatUgx(ord.totalUgx)}</strong> &bull; {ord.deliveryZoneName}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between gap-2 border-t border-[#F1F5F9] bg-white px-5 py-3.5 text-xs">
          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#FFF0F2] hover:bg-[#FFE0E4] px-3.5 py-2 font-bold text-[#C91E32] transition cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>

          {tab !== "orders" && user.role !== "admin" && (
            <button
              type="submit"
              form="prefs-form"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#00AAFF] hover:bg-[#0099F7] px-5 py-2 font-bold text-white transition cursor-pointer"
            >
              {saving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Check className="h-3.5 w-3.5" />
              )}
              Save Preferences
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
