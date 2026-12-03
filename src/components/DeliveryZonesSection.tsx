"use client";

import React from "react";
import { CheckCircle2, Truck } from "lucide-react";
import { DeliveryZone } from "@/lib/types";
import { formatUgx } from "@/lib/uganda";

export interface DeliveryZonesSectionProps {
  zones: DeliveryZone[];
  selectedZone: DeliveryZone;
  onSelectZone: (zone: DeliveryZone) => void;
}

export function DeliveryZonesSection({
  zones,
  selectedZone,
  onSelectZone,
}: DeliveryZonesSectionProps) {
  return (
    <section
      aria-label="Delivery zones"
      className="rounded-2xl border border-[#E5E5E5] bg-[#FFFFFF] p-4 sm:p-6 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-[20px] sm:text-[24px] font-extrabold leading-tight text-[#000000]">
            Kampala Boda &amp; Upcountry Bus Delivery Zones
          </h2>
          <p className="mt-1 text-[13px] text-[#666666]">
            Transparent UGX rates • Click a zone to update checkout &amp; WhatsApp totals
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EAFBF0] px-3 py-1 text-xs font-semibold text-[#027A32]">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
          Inspect Before Paying in Kampala
        </span>
      </div>

      {zones.length === 0 ? (
        <div className="rounded-xl bg-[#F2F1F0] p-4 text-center text-xs font-medium text-[#595959]">
          Delivery zone rates are temporarily unavailable. Please confirm via WhatsApp at checkout.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {zones.map((zone) => {
            const active = selectedZone?.id === zone.id;
            return (
              <button
                key={zone.id}
                type="button"
                aria-pressed={active}
                onClick={() => onSelectZone(zone)}
                className={`flex flex-col justify-between rounded-xl border p-3.5 text-left transition cursor-pointer ${
                  active
                    ? "bg-[#EAF7FF] border-[#00AAFF] ring-1 ring-[#00AAFF]"
                    : "bg-[#F2F1F0] border-transparent hover:bg-[#EAE8E6]"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-1.5">
                    <span
                      className={`text-sm font-extrabold tabular-nums ${
                        zone.feeUgx === 0 ? "text-[#027A32]" : "text-[#000000]"
                      }`}
                    >
                      {zone.feeUgx === 0 ? "FREE" : formatUgx(zone.feeUgx)}
                    </span>

                    <div className="flex items-center gap-1">
                      <span
                        className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                          zone.codAllowed
                            ? "bg-[#EAFBF0] text-[#027A32]"
                            : "bg-[#FFF6DB] text-[#9A6700]"
                        }`}
                      >
                        {zone.codAllowed ? "COD Ready" : "Prepaid MoMo/Card"}
                      </span>
                      {active && (
                        <CheckCircle2
                          aria-hidden="true"
                          className="h-4 w-4 shrink-0 text-[#006BB3]"
                        />
                      )}
                    </div>
                  </div>

                  <h3 className="mt-1.5 text-[13px] font-bold text-[#292929] leading-snug">
                    {zone.name}
                  </h3>
                  <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-[#595959]">
                    {zone.areas}
                  </p>

                  {zone.freeAboveUgx !== null && zone.freeAboveUgx > 0 && (
                    <p className="mt-1.5 text-[11px] font-semibold text-[#006BB3]">
                      Free ≥ {formatUgx(zone.freeAboveUgx)}
                    </p>
                  )}
                </div>

                <div className="mt-2.5 flex items-center gap-1 border-t border-[#E5E5E5]/80 pt-2 text-[11px] font-medium text-[#292929]">
                  <Truck className="h-3.5 w-3.5 shrink-0 text-[#006BB3]" />
                  <span className="truncate">{zone.etaLabel}</span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
