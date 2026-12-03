"use client";

import React, { useEffect, useState } from "react";
import { CheckCircle2, Clock, Loader2, Search, ShieldCheck, Truck, X } from "lucide-react";
import { OrderRecord } from "@/lib/types";
import { formatUgx, PAYMENT_METHOD_LABELS } from "@/lib/uganda";

interface Props {
  open: boolean;
  initialOrderRef?: string;
  onClose: () => void;
}

export function OrderTrackerModal({ open, initialOrderRef = "", onClose }: Props) {
  const [refInput, setRefInput] = useState(initialOrderRef);
  const [loading, setLoading] = useState(false);
  const [order, setOrder] = useState<OrderRecord | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setRefInput(initialOrderRef);
  }, [initialOrderRef]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const lookupOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refInput.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/orders?ref=${encodeURIComponent(refInput.trim())}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Order not found");
      setOrder(data.order);
    } catch (err) {
      setOrder(null);
      setError(err instanceof Error ? err.message : "Order not found");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="animate-avito-backdrop fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 p-0 sm:p-4"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="order-tracker-modal-title"
        className="animate-avito-modal w-full max-w-md rounded-t-2xl sm:rounded-2xl border border-[#E5E5E5] bg-[#FFFFFF] shadow-xl overflow-hidden"
      >
        <div className="flex items-center justify-between gap-2 border-b border-[#EFEFEF] px-5 py-4">
          <div className="min-w-0">
            <h3 id="order-tracker-modal-title" className="text-[18px] font-bold text-[#000000]">
              Track Your Order
            </h3>
            <p className="text-[13px] text-[#666666]">
              Enter your order reference to view live payment &amp; delivery status
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close order tracker modal"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#F2F1F0] text-[#292929] hover:bg-[#E5E5E5] transition cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-4 max-h-[75vh] overflow-y-auto">
          <form onSubmit={lookupOrder} className="flex gap-2">
            <input
              type="text"
              aria-label="Order reference number"
              value={refInput}
              onChange={(e) => setRefInput(e.target.value)}
              placeholder="Enter Order Ref (e.g. WK-26123456)"
              className="flex-1 min-w-0 rounded-xl border border-transparent bg-[#F2F1F0] px-3.5 py-2.5 text-xs font-bold uppercase text-[#000000] placeholder:normal-case placeholder:font-normal placeholder:text-[#666666] focus:border-[#00AAFF] focus:bg-[#FFFFFF] focus:outline-none"
            />
            <button
              type="submit"
              disabled={loading}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#00AAFF] hover:bg-[#0099F7] disabled:opacity-50 px-4 py-2.5 text-xs font-bold text-white transition-colors cursor-pointer"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
              Track
            </button>
          </form>

          {error && (
            <div className="rounded-xl border border-[#C91E32]/20 bg-[#FFF0F2] p-3 text-xs font-semibold text-[#C91E32]">
              {error}
            </div>
          )}

          {order && (
            <div className="rounded-2xl border border-[#E5E5E5] bg-[#FFFFFF] p-4 space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-extrabold text-sm text-[#000000] tabular-nums">
                  {order.orderRef}
                </span>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-bold ${
                    order.paymentStatus === "paid"
                      ? "bg-[#EAFBF0] text-[#027A32]"
                      : order.paymentStatus === "cod_confirmed"
                      ? "bg-[#EAF7FF] text-[#006BB3]"
                      : "bg-[#FFF6DB] text-[#9A6700]"
                  }`}
                >
                  {order.paymentStatus === "paid" ? (
                    <>
                      <ShieldCheck className="h-3.5 w-3.5 shrink-0" /> PAID &amp; CONFIRMED
                    </>
                  ) : order.paymentStatus === "cod_confirmed" ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" /> CONFIRMED (CASH ON DELIVERY)
                    </>
                  ) : (
                    <>
                      <Clock className="h-3.5 w-3.5 shrink-0" /> AWAITING PAYMENT
                    </>
                  )}
                </span>
              </div>

              <div className="space-y-1.5 text-[#292929] border-t border-[#EFEFEF] pt-2.5">
                <div>
                  Recipient: <strong>{order.customerName}</strong> ({order.customerPhone})
                </div>
                <div className="flex items-start gap-1.5">
                  <Truck className="h-3.5 w-3.5 shrink-0 text-[#006BB3] mt-0.5" />
                  <span className="min-w-0 break-words">
                    {order.deliveryZoneName} — {order.deliveryAddress}
                  </span>
                </div>
                <div>
                  Payment Method: <strong>{PAYMENT_METHOD_LABELS[order.paymentMethod]}</strong>
                </div>
                <div className="text-sm font-extrabold text-[#000000] pt-1 tabular-nums">
                  Total: {formatUgx(order.totalUgx)}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
