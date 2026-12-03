"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  CreditCard,
  Loader2,
  MapPin,
  MessageCircle,
  ShieldCheck,
  Smartphone,
  Trash2,
  Truck,
  Wallet,
  X,
} from "lucide-react";
import {
  CartItem,
  DeliveryZone,
  OrderRecord,
  PaymentMethod,
  UserAccount,
} from "@/lib/types";
import {
  buildCartWhatsAppUrl,
  computeDeliveryFee,
  detectTelco,
  formatUgx,
} from "@/lib/uganda";

interface Props {
  open: boolean;
  onClose: () => void;
  items: CartItem[];
  zones: DeliveryZone[];
  selectedZone: DeliveryZone;
  onSelectZone: (zone: DeliveryZone) => void;
  onUpdateQty: (id: string, delta: number) => void;
  onRemoveItem: (id: string) => void;
  onClearCart: () => void;
  bundleDiscountUgx: number;
  giftNote: string;
  onGiftNoteChange: (note: string) => void;
  currentUser?: UserAccount | null;
}

export function CheckoutDrawer({
  open,
  onClose,
  items,
  zones,
  selectedZone,
  onSelectZone,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
  bundleDiscountUgx,
  giftNote,
  onGiftNoteChange,
  currentUser = null,
}: Props) {
  const [customerName, setCustomerName] = useState(currentUser?.name || "");
  const [customerPhone, setCustomerPhone] = useState(currentUser?.phone || "");
  const [deliveryAddress, setDeliveryAddress] = useState(
    currentUser?.preferences?.defaultAddress || ""
  );
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(
    currentUser?.preferences?.preferredPaymentMethod || "mtn_momo"
  );
  const preferredGateway = "flutterwave" as const;
  const [submitting, setSubmitting] = useState(false);
  const [verifyingWebhook, setVerifyingWebhook] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdOrder, setCreatedOrder] = useState<OrderRecord | null>(null);
  const [gatewayInstructions, setGatewayInstructions] = useState<string>("");
  const [webhookProof, setWebhookProof] = useState<string | null>(null);

  // Sync personal account defaults into checkout fields when user signs in or updates preferences
  useEffect(() => {
    if (!currentUser) return;
    setCustomerName((prev) => prev || currentUser.name);
    setCustomerPhone((prev) => prev || currentUser.phone);
    setDeliveryAddress((prev) => prev || currentUser.preferences.defaultAddress);
    if (currentUser.preferences.preferredPaymentMethod) {
      setPaymentMethod(currentUser.preferences.preferredPaymentMethod);
    }
  }, [currentUser]);

  // Guard COD if user switches to Upcountry Bus zone
  useEffect(() => {
    if (!selectedZone.codAllowed && paymentMethod === "cod") {
      setPaymentMethod("mtn_momo");
    }
  }, [selectedZone, paymentMethod]);

  const resetCheckout = useCallback(() => {
    if (createdOrder?.paymentStatus === "cod_confirmed") {
      onClearCart();
    }
    setCreatedOrder(null);
    setWebhookProof(null);
    setError(null);
    onClose();
  }, [createdOrder, onClearCart, onClose]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") resetCheckout();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [open, resetCheckout]);

  if (!open) return null;

  const subtotalUgx = items.reduce((sum, i) => sum + i.unitPriceUgx * i.quantity, 0);
  const netSubtotal = Math.max(0, subtotalUgx - bundleDiscountUgx);
  const { feeUgx, isFreeUnlocked, amountToFreeUgx } = computeDeliveryFee(
    selectedZone,
    netSubtotal
  );
  const totalUgx = netSubtotal + feeUgx;

  const detectedTelco = detectTelco(customerPhone);

  const whatsAppCheckoutUrl = buildCartWhatsAppUrl({
    items,
    zone: selectedZone,
    subtotalUgx,
    discountUgx: bundleDiscountUgx,
    deliveryFeeUgx: feeUgx,
    totalUgx,
    customerName: customerName || undefined,
    deliveryAddress: deliveryAddress || undefined,
    paymentMethod,
    orderRef: createdOrder?.orderRef,
    giftNote: giftNote || undefined,
  });

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    setWebhookProof(null);

    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName,
          customerPhone,
          momoPhone: customerPhone,
          deliveryZoneId: selectedZone.id,
          deliveryAddress,
          paymentMethod,
          preferredGateway,
          giftNote,
          discountUgx: bundleDiscountUgx,
          items,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Order failed");

      if (data.gatewayInit?.mode === "live_redirect" && data.gatewayInit?.redirectUrl) {
        window.location.href = data.gatewayInit.redirectUrl;
        return;
      }

      setCreatedOrder(data.order);
      setGatewayInstructions(data.gatewayInit?.instructions || "");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not submit order");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSimulateWebhookVerification = async () => {
    if (!createdOrder) return;
    setVerifyingWebhook(true);
    setError(null);
    try {
      const res = await fetch("/api/payments/simulate-webhook", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderRef: createdOrder.orderRef,
          gateway: preferredGateway,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Webhook verification failed");
      setCreatedOrder(data.order);
      setWebhookProof(
        `Payment of ${formatUgx(data.order.totalUgx)} confirmed • Preparing your order for dispatch`
      );
      onClearCart();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Webhook verification failed");
    } finally {
      setVerifyingWebhook(false);
    }
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) resetCheckout();
      }}
      className="animate-avito-backdrop fixed inset-0 z-50 flex justify-end bg-black/45"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="checkout-drawer-title"
        className="animate-avito-drawer flex h-full w-full max-w-lg flex-col border-l border-[#E5E5E5] bg-[#FFFFFF] shadow-xl"
      >
        {/* Drawer Header */}
        <div className="flex items-center justify-between gap-2 border-b border-[#EFEFEF] px-4 sm:px-5 py-3.5">
          <div className="min-w-0">
            <h2
              id="checkout-drawer-title"
              className="text-[18px] font-bold text-[#000000] tabular-nums"
            >
              {createdOrder ? `Order ${createdOrder.orderRef}` : `Your Bag (${items.length})`}
            </h2>
            <p className="text-[12px] text-[#666666]">
              UGX Mobile Money (MTN / Airtel), Cards &amp; Kampala COD
            </p>
          </div>
          <button
            type="button"
            onClick={resetCheckout}
            aria-label="Close checkout drawer"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#F2F1F0] text-[#292929] hover:bg-[#E5E5E5] transition cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {createdOrder ? (
            /* Order Created / Live Webhook Verification Screen */
            <div className="space-y-4">
              <div
                className={`rounded-2xl p-4 border ${
                  createdOrder.paymentStatus === "paid" ||
                  createdOrder.paymentStatus === "cod_confirmed"
                    ? "border-[#027A32]/25 bg-[#EAFBF0]"
                    : "border-[#9A6700]/25 bg-[#FFF6DB]"
                }`}
              >
                <div className="flex items-center gap-2">
                  <ShieldCheck
                    className={`h-6 w-6 shrink-0 ${
                      createdOrder.paymentStatus === "paid" ||
                      createdOrder.paymentStatus === "cod_confirmed"
                        ? "text-[#027A32]"
                        : "text-[#9A6700]"
                    }`}
                  />
                  <div className="min-w-0">
                    <div className="text-sm font-extrabold text-[#000000]">
                      {createdOrder.paymentStatus === "paid"
                        ? "Payment Confirmed — Order Received!"
                        : createdOrder.paymentStatus === "cod_confirmed"
                        ? "Cash on Delivery Order Confirmed!"
                        : "Awaiting Payment Confirmation"}
                    </div>
                    <div className="text-xs text-[#292929] tabular-nums">
                      Order Reference: <strong>{createdOrder.orderRef}</strong> •{" "}
                      <strong>{formatUgx(createdOrder.totalUgx)}</strong>
                    </div>
                  </div>
                </div>

                {gatewayInstructions && createdOrder.paymentStatus === "awaiting_webhook" && (
                  <p className="mt-2.5 rounded-xl bg-[#FFFFFF] p-3 text-xs text-[#292929] border border-[#E5E5E5]">
                    {gatewayInstructions}
                  </p>
                )}

                {webhookProof && (
                  <div className="mt-2.5 flex items-center gap-1.5 rounded-xl bg-[#027A32] px-3 py-2 text-xs font-bold text-white tabular-nums">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>{webhookProof}</span>
                  </div>
                )}
              </div>

              {/* Payment Confirmation Trigger */}
              {createdOrder.paymentStatus === "awaiting_webhook" && (
                <button
                  type="button"
                  disabled={verifyingWebhook}
                  onClick={handleSimulateWebhookVerification}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#00AAFF] hover:bg-[#0099F7] disabled:opacity-50 py-3.5 px-4 text-xs sm:text-sm font-extrabold text-white transition-colors cursor-pointer"
                >
                  {verifyingWebhook ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Smartphone className="h-4 w-4" />
                  )}
                  Confirm Payment Completed
                </button>
              )}

              {/* Delivery Summary */}
              <div className="rounded-2xl bg-[#F2F1F0] p-3.5 text-xs text-[#292929] space-y-1.5">
                <div className="font-bold text-[#000000]">Delivery Details</div>
                <div>
                  Recipient: <strong>{createdOrder.customerName}</strong> ({createdOrder.customerPhone})
                </div>
                <div>
                  Zone: <strong>{createdOrder.deliveryZoneName}</strong>
                </div>
                <div>
                  Landmark / Address: <strong>{createdOrder.deliveryAddress}</strong>
                </div>
                {createdOrder.gatewayReference && (
                  <div>
                    Transaction Ref: <span className="font-semibold">{createdOrder.gatewayReference}</span>
                  </div>
                )}
              </div>

              {/* Send Order Copy to WhatsApp */}
              <a
                href={whatsAppCheckoutUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#04E061] hover:bg-[#03C755] py-3 px-4 text-xs sm:text-sm font-bold text-[#000000] transition-colors cursor-pointer"
              >
                <MessageCircle className="h-4 w-4 shrink-0" />
                Send Order Receipt to Kampala Dispatch on WhatsApp
              </a>

              <button
                type="button"
                onClick={resetCheckout}
                className="w-full rounded-xl border border-[#E5E5E5] bg-[#FFFFFF] py-2.5 text-xs font-bold text-[#292929] hover:bg-[#F2F1F0] transition-colors cursor-pointer"
              >
                Continue Shopping
              </button>
            </div>
          ) : items.length === 0 ? (
            <div className="py-16 text-center space-y-2">
              <div className="text-3xl">🛍️</div>
              <div className="text-sm font-bold text-[#000000]">Your shopping bag is empty</div>
              <p className="text-xs text-[#666666]">
                Explore kids&apos; accessories, gift bundles, or calculate wallpaper rolls!
              </p>
            </div>
          ) : (
            <>
              {/* Free Delivery Progress Banner */}
              {amountToFreeUgx !== null && (
                <div className="rounded-xl bg-[#EAF7FF] border border-[#00AAFF]/25 px-3 py-2 text-xs">
                  {isFreeUnlocked ? (
                    <span className="font-bold text-[#027A32]">
                      🎉 You unlocked FREE delivery in {selectedZone.name}!
                    </span>
                  ) : (
                    <span className="text-[#292929] tabular-nums">
                      Add <strong>{formatUgx(amountToFreeUgx)}</strong> more for{" "}
                      <strong className="text-[#006BB3]">FREE {selectedZone.name} delivery</strong>
                    </span>
                  )}
                </div>
              )}

              {/* Cart Items */}
              <div className="space-y-2.5">
                {items.map((item) => (
                  <div
                    key={item.id}
                    className="flex gap-3 rounded-2xl border border-[#E5E5E5] p-2.5 bg-[#FFFFFF]"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={item.image}
                      alt={item.title}
                      className="h-16 w-16 shrink-0 rounded-xl object-cover bg-[#F2F1F0]"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-1">
                        <h4 className="line-clamp-1 text-xs font-bold text-[#000000]">
                          {item.title}
                        </h4>
                        <button
                          type="button"
                          onClick={() => onRemoveItem(item.id)}
                          aria-label={`Remove ${item.title} from bag`}
                          className="text-[#666666] hover:text-[#C91E32] hover:bg-[#FFF0F2] rounded-md p-1 transition-colors cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      {item.metaNote && (
                        <p className="text-[11px] font-semibold text-[#006BB3] line-clamp-1">
                          {item.metaNote}
                        </p>
                      )}
                      <div className="mt-1.5 flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-[#000000] tabular-nums">
                          {formatUgx(item.unitPriceUgx * item.quantity)}
                        </span>
                        <div className="inline-flex items-center rounded-lg border border-[#E5E5E5] bg-[#F2F1F0]">
                          <button
                            type="button"
                            onClick={() => onUpdateQty(item.id, -1)}
                            aria-label={`Decrease quantity for ${item.title}`}
                            className="px-2.5 py-0.5 text-xs font-bold text-[#292929] hover:bg-[#EAE8E6] rounded-l-lg cursor-pointer"
                          >
                            −
                          </button>
                          <span className="px-2 text-xs font-bold text-[#000000] tabular-nums">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => onUpdateQty(item.id, 1)}
                            aria-label={`Increase quantity for ${item.title}`}
                            className="px-2.5 py-0.5 text-xs font-bold text-[#292929] hover:bg-[#EAE8E6] rounded-r-lg cursor-pointer"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Checkout Form */}
              <form id="ugx-checkout-form" onSubmit={handlePlaceOrder} className="space-y-3.5 pt-2">
                {/* Tiered Kampala & Upcountry Delivery Zone Selector */}
                <div className="rounded-2xl bg-[#F2F1F0] p-3 space-y-2">
                  <label
                    htmlFor="checkout-zone-select"
                    className="flex items-center gap-1.5 text-xs font-extrabold text-[#000000]"
                  >
                    <MapPin className="h-3.5 w-3.5 text-[#006BB3]" />
                    Delivery Zone (Kampala &amp; Upcountry Tiers)
                  </label>
                  <select
                    id="checkout-zone-select"
                    value={selectedZone.id}
                    onChange={(e) => {
                      const z = zones.find((x) => x.id === e.target.value);
                      if (z) onSelectZone(z);
                    }}
                    className="w-full rounded-xl border border-[#E5E5E5] bg-[#FFFFFF] px-3 py-2 text-xs font-bold text-[#000000] tabular-nums focus:border-[#00AAFF] focus:outline-none cursor-pointer"
                  >
                    {zones.map((z) => (
                      <option key={z.id} value={z.id}>
                        {z.name} — {z.feeUgx === 0 ? "FREE" : formatUgx(z.feeUgx)} ({z.etaLabel})
                      </option>
                    ))}
                  </select>
                  <p className="text-[11px] text-[#595959]">
                    <Truck className="inline h-3 w-3 mr-1 text-[#006BB3]" />
                    {selectedZone.areas} • <strong>{selectedZone.transportMode}</strong>
                  </p>
                </div>

                {/* Customer & Landmark Inputs */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="min-w-0">
                    <label
                      htmlFor="checkout-name"
                      className="block text-[11px] font-bold text-[#292929] mb-1"
                    >
                      Full Name *
                    </label>
                    <input
                      id="checkout-name"
                      required
                      type="text"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="e.g. Sarah Namukasa"
                      className="w-full rounded-xl border border-transparent bg-[#F2F1F0] px-3 py-2 text-xs font-medium text-[#292929] placeholder:text-[#666666] focus:border-[#00AAFF] focus:bg-[#FFFFFF] focus:outline-none"
                    />
                  </div>
                  <div className="min-w-0">
                    <label
                      htmlFor="checkout-phone"
                      className="flex items-center justify-between text-[11px] font-bold text-[#292929] mb-1"
                    >
                      <span>MoMo / Phone Number *</span>
                      {detectedTelco !== "OTHER" && (
                        <span
                          className={`rounded px-1.5 py-0.2 text-[10px] font-extrabold ${
                            detectedTelco === "MTN"
                              ? "bg-[#FFCC00] text-[#000000]"
                              : "bg-[#ED1C24] text-white"
                          }`}
                        >
                          {detectedTelco}
                        </span>
                      )}
                    </label>
                    <input
                      id="checkout-phone"
                      required
                      type="tel"
                      value={customerPhone}
                      onChange={(e) => {
                        const val = e.target.value;
                        setCustomerPhone(val);
                        const tel = detectTelco(val);
                        if (tel === "MTN" && paymentMethod === "airtel_money") {
                          setPaymentMethod("mtn_momo");
                        } else if (tel === "AIRTEL" && paymentMethod === "mtn_momo") {
                          setPaymentMethod("airtel_money");
                        }
                      }}
                      placeholder="e.g. 0708 272 385 or 0772 123 456"
                      className="w-full rounded-xl border border-transparent bg-[#F2F1F0] px-3 py-2 text-xs font-bold text-[#292929] placeholder:text-[#666666] tabular-nums focus:border-[#00AAFF] focus:bg-[#FFFFFF] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="checkout-address"
                    className="block text-[11px] font-bold text-[#292929] mb-1"
                  >
                    Street, Apartment, Stage or Bus Terminal Landmark *
                  </label>
                  <input
                    id="checkout-address"
                    required
                    type="text"
                    value={deliveryAddress}
                    onChange={(e) => setDeliveryAddress(e.target.value)}
                    placeholder="e.g. Plot 14 Kampala Rd near French Plaza, or Mbarara High St (YY Bus)"
                    className="w-full rounded-xl border border-transparent bg-[#F2F1F0] px-3 py-2 text-xs text-[#292929] placeholder:text-[#666666] focus:border-[#00AAFF] focus:bg-[#FFFFFF] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="checkout-gift-note"
                    className="block text-[11px] font-medium text-[#595959] mb-1"
                  >
                    Optional Gift Wrap Note
                  </label>
                  <input
                    id="checkout-gift-note"
                    type="text"
                    value={giftNote}
                    onChange={(e) => onGiftNoteChange(e.target.value)}
                    placeholder="Optional birthday or baby-shower message"
                    className="w-full rounded-xl border border-transparent bg-[#F2F1F0] px-3 py-1.5 text-xs text-[#292929] placeholder:text-[#666666] focus:border-[#00AAFF] focus:bg-[#FFFFFF] focus:outline-none"
                  />
                </div>

                {/* Prioritized UGX Payment Methods */}
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-[#000000]">
                      Select Payment Method
                    </span>
                    <span className="text-[11px] font-medium text-[#595959]">
                      All prices in UGX
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      aria-pressed={paymentMethod === "mtn_momo"}
                      onClick={() => setPaymentMethod("mtn_momo")}
                      className={`min-w-0 flex items-center gap-2 rounded-xl border p-2.5 text-left transition cursor-pointer ${
                        paymentMethod === "mtn_momo"
                          ? "border-[#292929] bg-[#FFF6DB] ring-1 ring-[#292929]"
                          : "border-[#E5E5E5] bg-[#FFFFFF] hover:bg-[#F2F1F0]"
                      }`}
                    >
                      <span className="flex h-7 w-9 shrink-0 items-center justify-center rounded-lg bg-[#FFCC00] text-[10px] font-black text-[#000000]">
                        MoMo
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#000000] truncate">MTN MoMo</div>
                        <div className="text-[10px] text-[#595959] tabular-nums">
                          077 / 078 / 076
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      aria-pressed={paymentMethod === "airtel_money"}
                      onClick={() => setPaymentMethod("airtel_money")}
                      className={`min-w-0 flex items-center gap-2 rounded-xl border p-2.5 text-left transition cursor-pointer ${
                        paymentMethod === "airtel_money"
                          ? "border-[#C91E32] bg-[#FFF0F2] ring-1 ring-[#C91E32]"
                          : "border-[#E5E5E5] bg-[#FFFFFF] hover:bg-[#F2F1F0]"
                      }`}
                    >
                      <span className="flex h-7 w-9 shrink-0 items-center justify-center rounded-lg bg-[#ED1C24] text-[10px] font-black text-white">
                        Airtel
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#000000] truncate">
                          Airtel Money
                        </div>
                        <div className="text-[10px] text-[#595959] tabular-nums">
                          070 / 075 / 074
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      aria-pressed={paymentMethod === "card"}
                      onClick={() => setPaymentMethod("card")}
                      className={`min-w-0 flex items-center gap-2 rounded-xl border p-2.5 text-left transition cursor-pointer ${
                        paymentMethod === "card"
                          ? "border-[#00AAFF] bg-[#EAF7FF] ring-1 ring-[#00AAFF]"
                          : "border-[#E5E5E5] bg-[#FFFFFF] hover:bg-[#F2F1F0]"
                      }`}
                    >
                      <span className="flex h-7 w-9 shrink-0 items-center justify-center rounded-lg bg-[#00AAFF] text-white">
                        <CreditCard className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#000000] truncate">Visa / Card</div>
                        <div className="text-[10px] text-[#595959]">3DS Secure UGX</div>
                      </div>
                    </button>

                    <button
                      type="button"
                      disabled={!selectedZone.codAllowed}
                      aria-pressed={paymentMethod === "cod"}
                      onClick={() => setPaymentMethod("cod")}
                      className={`min-w-0 flex items-center gap-2 rounded-xl border p-2.5 text-left transition ${
                        !selectedZone.codAllowed
                          ? "opacity-45 cursor-not-allowed border-[#E5E5E5] bg-[#F2F1F0]"
                          : paymentMethod === "cod"
                          ? "border-[#027A32] bg-[#EAFBF0] ring-1 ring-[#027A32] cursor-pointer"
                          : "border-[#E5E5E5] bg-[#FFFFFF] hover:bg-[#F2F1F0] cursor-pointer"
                      }`}
                    >
                      <span className="flex h-7 w-9 shrink-0 items-center justify-center rounded-lg bg-[#027A32] text-white">
                        <Wallet className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#000000] truncate">
                          Cash / Arrival
                        </div>
                        <div className="text-[10px] text-[#595959]">
                          {selectedZone.codAllowed ? "Kampala COD" : "Kampala Only"}
                        </div>
                      </div>
                    </button>
                  </div>
                </div>

                {error && (
                  <div className="rounded-xl border border-[#C91E32]/20 bg-[#FFF0F2] p-2.5 text-xs font-semibold text-[#C91E32]">
                    {error}
                  </div>
                )}
              </form>
            </>
          )}
        </div>

        {/* Sticky Checkout Totals & CTA Footer */}
        {!createdOrder && items.length > 0 && (
          <div className="border-t border-[#E5E5E5] bg-[#FFFFFF] p-4 space-y-2.5">
            <div className="space-y-1 text-xs">
              <div className="flex justify-between text-[#595959] tabular-nums">
                <span>Items Subtotal</span>
                <span>{formatUgx(subtotalUgx)}</span>
              </div>
              {bundleDiscountUgx > 0 && (
                <div className="flex justify-between font-bold text-[#027A32] tabular-nums">
                  <span>Gift Bundle Discount</span>
                  <span>-{formatUgx(bundleDiscountUgx)}</span>
                </div>
              )}
              <div className="flex justify-between text-[#595959] tabular-nums">
                <span>Delivery ({selectedZone.name})</span>
                <span className={feeUgx === 0 ? "font-bold text-[#027A32]" : ""}>
                  {feeUgx === 0 ? "FREE" : formatUgx(feeUgx)}
                </span>
              </div>
              <div className="flex justify-between border-t border-[#EFEFEF] pt-1.5 text-base font-extrabold text-[#000000] tabular-nums">
                <span>Total to Pay</span>
                <span>{formatUgx(totalUgx)}</span>
              </div>
            </div>

            <div className="grid grid-cols-5 gap-2">
              <button
                type="submit"
                form="ugx-checkout-form"
                disabled={submitting}
                className="col-span-3 min-w-0 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#00AAFF] hover:bg-[#0099F7] disabled:opacity-50 py-3 px-3 text-xs sm:text-sm font-extrabold text-white transition-colors cursor-pointer tabular-nums"
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                ) : (
                  <ShieldCheck className="h-4 w-4 shrink-0" />
                )}
                {paymentMethod === "cod" ? "Confirm COD Order" : `Pay ${formatUgx(totalUgx)}`}
              </button>

              <a
                href={whatsAppCheckoutUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="col-span-2 min-w-0 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#04E061] hover:bg-[#03C755] py-3 px-2 text-xs font-extrabold text-[#000000] transition-colors cursor-pointer"
              >
                <MessageCircle className="h-4 w-4 shrink-0" />
                WhatsApp
              </a>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
