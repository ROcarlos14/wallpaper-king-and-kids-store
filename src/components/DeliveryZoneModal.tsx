"use client";

import React, { useEffect } from "react";
import { CheckCircle2, Truck, X } from "lucide-react";
import { DeliveryZone } from "@/lib/types";
import { formatUgx } from "@/lib/uganda";

export interface DeliveryZoneModalProps {
  open: boolean;
  zones: DeliveryZone[];
  selectedZone: DeliveryZone;
  onSelectZone: (zone: DeliveryZone) => void;
  onClose: () => void;
}

export function DeliveryZoneModal({
  open,
  zones,
  selectedZone,
  onSelectZone,
  onClose,
}: DeliveryZoneModalProps) {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 p-0 sm:p-4"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="delivery-zone-modal-title"
        className="w-full max-w-lg rounded-t-2xl sm:rounded-2xl border border-[#E5E5E5] bg-[#FFFFFF] shadow-xl overflow-hidden"
      >
        <div className="flex items-center justify-between border-b border-[#EFEFEF] px-5 py-4">
          <div>
            <h3
              id="delivery-zone-modal-title"
              className="text-[18px] font-bold text-[#000000]"
            >
              Select Delivery Zone
            </h3>
            <p className="text-[13px] text-[#666666]">
              Updates Boda / Upcountry Bus fees &amp; COD availability
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close delivery zone modal"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F2F1F0] text-[#292929] hover:bg-[#E5E5E5] transition cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-2.5 max-h-[70vh] overflow-y-auto">
          {zones.length === 0 ? (
            <div className="rounded-xl bg-[#F2F1F0] p-4 text-center text-xs font-medium text-[#595959]">
              No delivery zones are currently listed. Kampala Central default rates apply.
            </div>
          ) : (
            zones.map((z) => {
              const active = selectedZone?.id === z.id;
              return (
                <button
                  key={z.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    onSelectZone(z);
                    onClose();
                  }}
                  className={`w-full rounded-xl border p-3.5 text-left transition cursor-pointer ${
                    active
                      ? "bg-[#EAF7FF] border-[#00AAFF] ring-1 ring-[#00AAFF]"
                      : "bg-[#F2F1F0] border-transparent hover:bg-[#EAE8E6]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-sm font-bold text-[#000000] truncate">
                        {z.name}
                      </span>
                      {active && (
                        <CheckCircle2
                          aria-hidden="true"
                          className="h-4 w-4 shrink-0 text-[#006BB3]"
                        />
                      )}
                    </div>
                    <span
                      className={`shrink-0 text-sm font-extrabold tabular-nums ${
                        z.feeUgx === 0 ? "text-[#027A32]" : "text-[#006BB3]"
                      }`}
                    >
                      {z.feeUgx === 0 ? "FREE" : formatUgx(z.feeUgx)}
                    </span>
                  </div>

                  <p className="mt-1 text-xs text-[#595959]">{z.areas}</p>

                  {z.freeAboveUgx !== null && z.freeAboveUgx > 0 && (
                    <p className="mt-1 text-[11px] font-semibold text-[#006BB3]">
                      Free delivery on orders ≥ {formatUgx(z.freeAboveUgx)}
                    </p>
                  )}

                  <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5 border-t border-[#E5E5E5]/70 pt-2 text-[11px]">
                    <span className="inline-flex items-center gap-1 font-medium text-[#292929]">
                      <Truck className="h-3.5 w-3.5 text-[#006BB3]" />
                      {z.etaLabel} • {z.transportMode}
                    </span>
                    <span
                      className={`rounded-md px-2 py-0.5 font-semibold ${
                        z.codAllowed
                          ? "bg-[#EAFBF0] text-[#027A32]"
                          : "bg-[#FFF6DB] text-[#9A6700]"
                      }`}
                    >
                      {z.codAllowed ? "✓ Cash on Delivery" : "Prepaid MoMo / Card"}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-[#595959]">{z.codNote}</p>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
