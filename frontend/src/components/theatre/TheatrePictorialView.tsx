'use client';

import React, { useMemo, useState } from 'react';
import { Eye, Film, RotateCcw, Sparkles } from 'lucide-react';
import {
  HallLayout,
  SeatAvailabilityStatus,
  SeatCategory,
} from '@/types/theatre';

interface TheatrePictorialViewProps {
  layout: HallLayout;
  seatStatusMap: Record<string, SeatAvailabilityStatus>;
  selectedSeatIds: string[];
  priceByCategory: Record<SeatCategory, number>;
  showTitle: string;
  onToggleSeat: (seatId: string) => void;
}

type DepthZone = 'front' | 'middle' | 'back';
type SideZone = 'left' | 'center' | 'right';

const ZONE_TRANSFORMS: Record<`${DepthZone}-${SideZone}`, { scale: number; originX: number; originY: number; label: string }> = {
  'front-left': { scale: 2.85, originX: 43, originY: 32, label: 'Front · Left Section' },
  'front-center': { scale: 3.1, originX: 50, originY: 30, label: 'Front · Center Section' },
  'front-right': { scale: 2.85, originX: 57, originY: 32, label: 'Front · Right Section' },
  'middle-left': { scale: 2.15, originX: 39, originY: 41, label: 'Middle · Left Section' },
  'middle-center': { scale: 2.25, originX: 50, originY: 39, label: 'Middle · Center Section' },
  'middle-right': { scale: 2.15, originX: 61, originY: 41, label: 'Middle · Right Section' },
  'back-left': { scale: 1.45, originX: 30, originY: 50, label: 'Back · Left Section' },
  'back-center': { scale: 1.5, originX: 50, originY: 48, label: 'Back · Center Section' },
  'back-right': { scale: 1.45, originX: 70, originY: 50, label: 'Back · Right Section' },
};

function getSeatZone(rowIdx: number, totalRows: number, colIdx: number, totalCols: number): `${DepthZone}-${SideZone}` {
  const depthRatio = totalRows > 1 ? rowIdx / (totalRows - 1) : 0.5;
  const depth: DepthZone = depthRatio < 0.34 ? 'front' : depthRatio < 0.68 ? 'middle' : 'back';

  const sideRatio = totalCols > 1 ? colIdx / (totalCols - 1) : 0.5;
  const side: SideZone = sideRatio < 0.3 ? 'left' : sideRatio > 0.7 ? 'right' : 'center';

  return `${depth}-${side}`;
}

export default function TheatrePictorialView({
  layout,
  seatStatusMap,
  selectedSeatIds,
  priceByCategory,
  showTitle,
  onToggleSeat,
}: TheatrePictorialViewProps) {
  const [hoveredSeatId, setHoveredSeatId] = useState<string | null>(null);
  const [previewSeatId, setPreviewSeatId] = useState<string | null>(null);
  const [showScreenOverlay, setShowScreenOverlay] = useState<boolean>(true);

  const selectedSet = useMemo(() => new Set(selectedSeatIds), [selectedSeatIds]);

  const rowIndexMap = useMemo(() => {
    const map = new Map<string, number>();
    layout.rows.forEach((r, idx) => map.set(r.row, idx));
    return map;
  }, [layout.rows]);

  const maxSeatNumber = useMemo(
    () => Math.max(1, ...layout.seats.map((s) => s.number)),
    [layout.seats]
  );

  // Compute perspective-aligned hotspot coordinates over overview.jpg
  const hotspots = useMemo(() => {
    const totalRows = Math.max(1, layout.rows.length - 1);
    const maxAbsX = Math.max(1, ...layout.seats.map((s) => Math.abs(s.x)));

    return layout.seats.map((seat) => {
      const rIdx = rowIndexMap.get(seat.row) ?? 0;
      const t = rIdx / totalRows; // 0 = front (Row A), 1 = back (Row J)
      const xNorm = seat.x / maxAbsX; // -1 .. +1

      const spreadHalfWidth = 15.5 + t * 29.5;
      const leftPct = 50 + xNorm * spreadHalfWidth;
      const curveLift = Math.pow(xNorm, 2) * (2.4 + t * 3.0);
      const topPct = 44.5 + t * 38.5 - curveLift;
      const sizePx = Math.round(10 + t * 14);

      return { seat, leftPct, topPct, sizePx, rIdx };
    });
  }, [layout.seats, layout.rows.length, rowIndexMap]);

  const previewTargetSeat = useMemo(() => {
    const id = previewSeatId ?? selectedSeatIds[0] ?? null;
    return id ? layout.seats.find((s) => s.id === id) ?? null : null;
  }, [previewSeatId, selectedSeatIds, layout.seats]);

  const activeZoneKey = useMemo(() => {
    if (!previewSeatId || !previewTargetSeat) return null;
    const rIdx = rowIndexMap.get(previewTargetSeat.row) ?? 0;
    return getSeatZone(rIdx, layout.rows.length, previewTargetSeat.number - 1, maxSeatNumber);
  }, [previewSeatId, previewTargetSeat, rowIndexMap, layout.rows.length, maxSeatNumber]);

  const zoneTransform = activeZoneKey ? ZONE_TRANSFORMS[activeZoneKey] : null;
  const hoveredSeat = hoveredSeatId ? layout.seats.find((s) => s.id === hoveredSeatId) : null;

  return (
    <div className="relative border border-gray-200 bg-white rounded-2xl overflow-hidden shadow-sm">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-white border-b border-gray-200 text-xs">
        <div className="flex items-center gap-2">
          <Sparkles className="w-3.5 h-3.5 text-amber-500" />
          <span className="font-bold text-gray-800">
            {zoneTransform
              ? `Approximate View · ${zoneTransform.label} (Seat ${previewSeatId})`
              : 'Photorealistic Hall Overview · Click Any Seat'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowScreenOverlay((v) => !v)}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold border transition-colors cursor-pointer ${
              showScreenOverlay
                ? 'bg-blue-50 text-blue-700 border-blue-200'
                : 'bg-gray-50 text-gray-600 border-gray-200 hover:bg-gray-100'
            }`}
          >
            <Film className="w-3 h-3" />
            {showScreenOverlay ? 'Screen Preview On' : 'Blank Screen'}
          </button>

          {previewSeatId ? (
            <button
              type="button"
              onClick={() => setPreviewSeatId(null)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold bg-gray-900 text-white hover:bg-gray-800 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              Back to Overview
            </button>
          ) : selectedSeatIds.length > 0 ? (
            <button
              type="button"
              onClick={() => setPreviewSeatId(selectedSeatIds[0])}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold bg-[#0D6EFD] text-white hover:bg-blue-700 transition-colors cursor-pointer"
            >
              <Eye className="w-3 h-3" />
              Approx. Seat View ({selectedSeatIds[0]})
            </button>
          ) : null}
        </div>
      </div>

      {/* 16:9 Photorealistic Viewport */}
      <div className="relative w-full aspect-video bg-neutral-950 overflow-hidden select-none">
        <div
          className="relative w-full h-full transition-transform duration-700 ease-out"
          style={
            zoneTransform
              ? {
                  transform: `scale(${zoneTransform.scale})`,
                  transformOrigin: `${zoneTransform.originX}% ${zoneTransform.originY}%`,
                }
              : {
                  transform: 'scale(1)',
                  transformOrigin: '50% 50%',
                }
          }
        >
          <img
            src="/theatre/overview.jpg"
            alt="Photorealistic cinema hall"
            className="w-full h-full object-cover"
            draggable={false}
          />

          {/* Poster / Show Preview Overlay on the Blank White Screen */}
          {showScreenOverlay && (
            <div
              className="pointer-events-none absolute flex flex-col items-center justify-center text-center px-3 overflow-hidden transition-opacity duration-300"
              style={{
                top: '18.2%',
                left: '37.9%',
                width: '24.2%',
                height: '21.1%',
                background:
                  'radial-gradient(circle at 50% 35%, #1e3a8a 0%, #0f172a 70%, #020617 100%)',
              }}
            >
              <span className="text-[7px] sm:text-[10px] font-bold tracking-[0.25em] text-amber-300 uppercase">
                Now Showing
              </span>
              <span className="mt-1 text-[9px] sm:text-sm font-extrabold text-white leading-tight line-clamp-2 drop-shadow">
                {showTitle}
              </span>
            </div>
          )}

          {/* Clickable Seat Hotspots (Overview Mode) */}
          {!previewSeatId &&
            hotspots.map(({ seat, leftPct, topPct, sizePx }) => {
              const status = seatStatusMap[seat.id] ?? 'available';
              const isSelected = selectedSet.has(seat.id);
              const isDisabled = status === 'booked' || status === 'held';

              let dotClass =
                'bg-white/15 border-white/40 hover:bg-blue-400/70 hover:border-white hover:scale-125';
              if (status === 'booked') {
                dotClass = 'bg-neutral-900/65 border-neutral-500/40 cursor-not-allowed';
              } else if (status === 'held') {
                dotClass = 'bg-orange-500/75 border-orange-200 cursor-not-allowed';
              } else if (isSelected) {
                dotClass =
                  'bg-[#0D6EFD] border-white scale-125 shadow-[0_0_12px_rgba(13,110,253,0.9)]';
              }

              return (
                <button
                  key={seat.id}
                  type="button"
                  disabled={isDisabled}
                  onClick={() => onToggleSeat(seat.id)}
                  onMouseEnter={() => setHoveredSeatId(seat.id)}
                  onMouseLeave={() => setHoveredSeatId(null)}
                  aria-label={`Seat ${seat.id}, ${seat.category}, ${isSelected ? 'selected' : status}`}
                  style={{
                    left: `${leftPct}%`,
                    top: `${topPct}%`,
                    width: `${sizePx}px`,
                    height: `${sizePx}px`,
                    transform: 'translate(-50%, -50%)',
                  }}
                  className={`absolute rounded-full border transition-all duration-150 ${dotClass}`}
                />
              );
            })}
        </div>

        {/* Floating Hover Tooltip */}
        {hoveredSeat && !previewSeatId && (
          <div className="pointer-events-none absolute bottom-3 left-3 px-3 py-1.5 bg-white/95 backdrop-blur border border-gray-200 rounded-lg text-[11px] font-bold text-gray-900 shadow-md">
            Seat {hoveredSeat.id} · {hoveredSeat.category} · ₹{priceByCategory[hoveredSeat.category]} ·{' '}
            {(seatStatusMap[hoveredSeat.id] ?? 'available').toUpperCase()}
          </div>
        )}
      </div>
    </div>
  );
}
