import React from "react";

export function BrandEmblem({ size = 35 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 38 38"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect x="3" y="3" width="14" height="14" rx="3.5" fill="#0F172A" />
      <rect x="21" y="3" width="14" height="14" rx="3.5" fill="#00AAFF" />
      <rect x="3" y="21" width="14" height="14" rx="3.5" fill="#0284C7" />
      <path
        d="M21 24.5C21 22.57 22.57 21 24.5 21H35V31.5C35 33.43 33.43 35 31.5 35H21V24.5Z"
        fill="#0F172A"
      />
      <path d="M29 21H35V27L29 21Z" fill="#38BDF8" />
    </svg>
  );
}

export function AvitoLogo({ compact = false }: { compact?: boolean }) {
  return (
    <div
      className={`inline-flex items-center select-none shrink-0 ${
        compact ? "gap-2" : "gap-2.5"
      }`}
    >
      <BrandEmblem size={compact ? 29 : 35} />
      <div className="flex flex-col justify-center text-left leading-none">
        <span
          className={`font-bold tracking-[-0.025em] text-[#0F172A] whitespace-nowrap ${
            compact
              ? "text-[14px] sm:text-[15px] leading-[1.08]"
              : "text-[17px] lg:text-[18px] leading-[1.08]"
          }`}
        >
          Wallpaper King
        </span>
        <span
          className={`mt-0.5 font-medium text-[#64748B] whitespace-nowrap ${
            compact
              ? "text-[10px] sm:text-[10.5px] leading-[1.12]"
              : "text-[11px] lg:text-[11.5px] leading-[1.12]"
          }`}
        >
          and Kids Store
        </span>
      </div>
    </div>
  );
}
