"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Minimize2,
  Move,
  Ruler,
  Sparkles,
  ZoomIn,
} from "lucide-react";
import { WallpaperSpecs } from "@/lib/types";

interface Props {
  images: string[];
  title: string;
  wallpaperSpecs: WallpaperSpecs | null;
}

export function WallpaperZoomPreview({
  images,
  title,
  wallpaperSpecs,
}: Props) {
  const [activeIdx, setActiveIdx] = useState(0);
  const [viewMode, setViewMode] = useState<"zoom" | "room">("zoom");
  const [zoom, setZoom] = useState<number>(1);
  const [origin, setOrigin] = useState<{ x: number; y: number }>({ x: 50, y: 50 });
  const [showRuler, setShowRuler] = useState<boolean>(Boolean(wallpaperSpecs));
  const containerRef = useRef<HTMLDivElement>(null);
  const touchStartRef = useRef<{ x: number; y: number; moved: boolean } | null>(null);

  const safeImages = images.length > 0 ? images : [];
  const hasMultiplePhotos = safeImages.length > 1;
  const activeImage = safeImages[activeIdx] || safeImages[0] || "";

  // Keyboard Left/Right strictly cycles ONLY this chosen product's own photos
  useEffect(() => {
    if (!hasMultiplePhotos) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") {
        setZoom(1);
        setActiveIdx((i) => Math.max(0, i - 1));
      } else if (e.key === "ArrowRight") {
        setZoom(1);
        setActiveIdx((i) => Math.min(safeImages.length - 1, i + 1));
      }
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [hasMultiplePhotos, safeImages.length]);

  const updateOriginFromClient = (clientX: number, clientY: number) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const x = Math.max(5, Math.min(95, ((clientX - rect.left) / rect.width) * 100));
    const y = Math.max(5, Math.min(95, ((clientY - rect.top) / rect.height) * 100));
    setOrigin({ x, y });
  };

  const cycleZoom = () => {
    setZoom((prev) => (prev === 1 ? 2.2 : prev === 2.2 ? 3.5 : 1));
  };

  // Strictly navigate ONLY within this chosen product's own photos
  const goPrevPhoto = () => {
    if (!hasMultiplePhotos) return;
    setZoom(1);
    setActiveIdx((i) => (i > 0 ? i - 1 : safeImages.length - 1));
  };

  const goNextPhoto = () => {
    if (!hasMultiplePhotos) return;
    setZoom(1);
    setActiveIdx((i) => (i < safeImages.length - 1 ? i + 1 : 0));
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (zoom > 1 || !e.touches[0]) return;
    touchStartRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
      moved: false,
    };
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (zoom > 1 && e.touches[0]) {
      updateOriginFromClient(e.touches[0].clientX, e.touches[0].clientY);
      return;
    }
    if (touchStartRef.current && e.touches[0]) {
      const dx = Math.abs(e.touches[0].clientX - touchStartRef.current.x);
      if (dx > 12) {
        touchStartRef.current.moved = true;
      }
    }
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (zoom > 1 || !touchStartRef.current || !e.changedTouches[0]) {
      touchStartRef.current = null;
      return;
    }
    const dx = e.changedTouches[0].clientX - touchStartRef.current.x;
    const dy = e.changedTouches[0].clientY - touchStartRef.current.y;
    touchStartRef.current = null;

    // Only swipe if this chosen product has multiple photos — never switch to another product
    if (hasMultiplePhotos && Math.abs(dx) >= 44 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      if (dx < 0) {
        goNextPhoto();
      } else {
        goPrevPhoto();
      }
    }
  };

  return (
    <div className="space-y-2.5">
      {/* Top Mode & Zoom Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#F2F1F0] p-1.5">
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-pressed={viewMode === "zoom"}
            onClick={() => setViewMode("zoom")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition cursor-pointer ${
              viewMode === "zoom"
                ? "bg-[#FFFFFF] text-[#000000] shadow-xs"
                : "text-[#595959] hover:text-[#000000]"
            }`}
          >
            <ZoomIn className="h-3.5 w-3.5 text-[#006BB3]" aria-hidden="true" />
            Photo &amp; Zoom
          </button>
          {wallpaperSpecs && (
            <button
              type="button"
              aria-pressed={viewMode === "room"}
              onClick={() => {
                setViewMode("room");
                setZoom(1);
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition cursor-pointer ${
                viewMode === "room"
                  ? "bg-[#FFFFFF] text-[#000000] shadow-xs"
                  : "text-[#595959] hover:text-[#000000]"
              }`}
            >
              <Sparkles className="h-3.5 w-3.5 text-[#006BB3]" aria-hidden="true" />
              Room Wall Preview
            </button>
          )}
        </div>

        {viewMode === "zoom" && (
          <div className="flex items-center gap-1">
            {[1, 2.2, 3.5].map((z) => (
              <button
                key={z}
                type="button"
                aria-pressed={zoom === z}
                onClick={() => setZoom(z)}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold tabular-nums transition cursor-pointer ${
                  zoom === z
                    ? "bg-[#00AAFF] text-white"
                    : "bg-[#FFFFFF] text-[#292929] hover:bg-[#EAE8E6]"
                }`}
              >
                {z === 1 ? "1×" : z === 2.2 ? "2.2×" : "3.5×"}
              </button>
            ))}
            {wallpaperSpecs && (
              <button
                type="button"
                aria-pressed={showRuler}
                aria-label="Toggle scale ruler"
                onClick={() => setShowRuler((v) => !v)}
                title="Toggle dimensions overlay"
                className={`ml-1 rounded-lg p-1.5 text-xs transition cursor-pointer ${
                  showRuler
                    ? "bg-[#292929] text-white"
                    : "bg-[#FFFFFF] text-[#595959] hover:text-[#000000]"
                }`}
              >
                <Ruler className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Main Interactive Viewport (Strictly Scoped to This Chosen Product's Photos) */}
      {viewMode === "zoom" ? (
        <div
          ref={containerRef}
          onClick={() => {
            if (activeImage && !touchStartRef.current?.moved) cycleZoom();
          }}
          onMouseMove={(e) => {
            if (zoom > 1) updateOriginFromClient(e.clientX, e.clientY);
          }}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          className={`group relative aspect-[4/3] sm:aspect-square w-full overflow-hidden rounded-2xl border border-[#E5E5E5] bg-[#F2F1F0] select-none touch-pan-y ${
            activeImage ? (zoom > 1 ? "cursor-zoom-out" : "cursor-zoom-in") : ""
          }`}
        >
          {safeImages.length === 0 ? (
            <div className="flex h-full w-full items-center justify-center text-sm font-medium text-[#757575]">
              No photo available
            </div>
          ) : zoom > 1 ? (
            /* Zoomed View on Current Photo */
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={activeImage}
              alt={title}
              style={{
                transform: `scale(${zoom})`,
                transformOrigin: `${origin.x}% ${origin.y}%`,
              }}
              className="h-full w-full object-cover transition-transform duration-150 ease-out"
              draggable={false}
            />
          ) : (
            /* Smooth Horizontal Sliding Carousel Track of ONLY This Product's Photos */
            <div
              style={{
                transform: `translate3d(-${activeIdx * 100}%, 0, 0)`,
              }}
              className="flex h-full w-full transition-transform duration-300 ease-out will-change-transform"
            >
              {safeImages.map((imgUrl, idx) => (
                <div key={`${imgUrl}-${idx}`} className="h-full w-full shrink-0">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={imgUrl}
                    alt={`${title} (${idx + 1} of ${safeImages.length})`}
                    className="h-full w-full object-cover"
                    draggable={false}
                  />
                </div>
              ))}
            </div>
          )}

          {/* Left / Right Photo Controls (Multi-Photo Product Only) */}
          {hasMultiplePhotos && zoom === 1 && (
            <>
              <button
                type="button"
                aria-label="Previous photo of this item"
                onClick={(e) => {
                  e.stopPropagation();
                  goPrevPhoto();
                }}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-white/92 text-[#000000] shadow-md hover:bg-white active:scale-95 transition cursor-pointer"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button
                type="button"
                aria-label="Next photo of this item"
                onClick={(e) => {
                  e.stopPropagation();
                  goNextPhoto();
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-white/92 text-[#000000] shadow-md hover:bg-white active:scale-95 transition cursor-pointer"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </>
          )}

          {/* Scale Ruler Overlay for Wallpapers */}
          {wallpaperSpecs && showRuler && (
            <div className="pointer-events-none absolute top-3 left-3 flex flex-col gap-0.5 rounded-lg bg-[#292929]/88 px-2.5 py-1.5 text-[11px] font-medium text-white tabular-nums">
              <span>
                Size: <strong>{wallpaperSpecs.rollWidthM}m × {wallpaperSpecs.rollLengthM}m</strong>
              </span>
              <span>
                Repeat:{" "}
                <strong>
                  {wallpaperSpecs.patternRepeatCm === 0
                    ? "Free Match"
                    : `${wallpaperSpecs.patternRepeatCm} cm`}
                </strong>
              </span>
            </div>
          )}

          {/* Photo Counter Pill */}
          {hasMultiplePhotos && (
            <span className="pointer-events-none absolute top-3 right-3 rounded-full bg-[#292929]/80 px-2.5 py-1 text-[11px] font-semibold text-white tabular-nums">
              {activeIdx + 1} / {safeImages.length}
            </span>
          )}

          {/* Bottom Interactive Hint */}
          <div className="pointer-events-none absolute right-3 bottom-3 left-3 flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FFFFFF]/95 px-3 py-1 text-[11px] font-medium text-[#292929] shadow-xs tabular-nums">
              {zoom > 1 ? (
                <>
                  <Move className="h-3.5 w-3.5 text-[#006BB3]" /> Drag to inspect detail ({zoom}×)
                </>
              ) : hasMultiplePhotos ? (
                <>
                  <ZoomIn className="h-3.5 w-3.5 text-[#006BB3]" /> Swipe photos ({activeIdx + 1}/
                  {safeImages.length}) or tap to zoom
                </>
              ) : (
                <>
                  <ZoomIn className="h-3.5 w-3.5 text-[#006BB3]" /> Tap photo to zoom up to 3.5×
                </>
              )}
            </span>
            <span className="rounded-full bg-[#292929]/80 p-1.5 text-white">
              {zoom > 1 ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            </span>
          </div>
        </div>
      ) : (
        /* Tiled Room Wall Mockup Inspector */
        <div className="relative aspect-[4/3] sm:aspect-square w-full overflow-hidden rounded-2xl border border-[#E5E5E5]">
          <div
            className="h-[75%] w-full bg-[#F2F1F0]"
            style={{
              backgroundImage: safeImages[0] ? `url(${safeImages[0]})` : undefined,
              backgroundSize: "190px 190px",
              backgroundRepeat: "repeat",
            }}
          />
          <div className="h-[4%] w-full border-t border-b border-black/10 bg-[#FFFFFF]" />
          <div className="h-[21%] w-full bg-[#D8B48A]" />

          <div className="pointer-events-none absolute inset-x-0 bottom-[14%] flex items-end justify-center gap-5 px-6">
            <div className="w-52 rounded-t-xl border-4 border-[#B07D4F] bg-[#FFFFFF]/95 p-2.5 shadow-md">
              <div className="grid grid-cols-6 gap-2 pb-2">
                {Array.from({ length: 6 }).map((_, idx) => (
                  <div key={idx} className="h-14 rounded-full bg-[#D4A373]" />
                ))}
              </div>
              <div className="h-4 w-full rounded bg-[#00AAFF]/25" />
            </div>
          </div>

          <div className="absolute top-3 left-3 rounded-lg bg-[#FFFFFF]/95 px-2.5 py-1 text-[11px] font-medium text-[#000000] shadow-xs">
            2.7m Standard Wall Scale View
          </div>
        </div>
      )}

      {/* Horizontal Thumbnail Strip for This Product's Photos */}
      {hasMultiplePhotos && (
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
          {safeImages.map((img, i) => (
            <button
              key={`${img}-${i}`}
              type="button"
              aria-label={`View photo ${i + 1} of ${safeImages.length}`}
              aria-pressed={activeIdx === i && viewMode === "zoom"}
              onClick={() => {
                setActiveIdx(i);
                setViewMode("zoom");
                setZoom(1);
              }}
              className={`h-12 w-12 sm:h-14 sm:w-14 shrink-0 overflow-hidden rounded-xl border transition-all duration-200 cursor-pointer ${
                activeIdx === i && viewMode === "zoom"
                  ? "border-[#FFFFFF] ring-2 ring-[#00AAFF] scale-[1.02]"
                  : "border-[#E5E5E5] opacity-75 hover:opacity-100"
              }`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={img} alt="" className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
