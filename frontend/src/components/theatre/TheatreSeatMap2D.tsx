'use client';

import React, { useMemo, useRef } from 'react';
import {
  HallLayout,
  HallSeatConfig,
  SeatAvailabilityStatus,
  SeatCategory,
} from '@/types/theatre';

interface TheatreSeatMap2DProps {
  layout: HallLayout;
  seatStatusMap: Record<string, SeatAvailabilityStatus>;
  selectedSeatIds: string[];
  priceByCategory: Record<SeatCategory, number>;
  maxSelectable?: number;
  onToggleSeat: (seatId: string) => void;
}

const CATEGORY_BADGE: Record<SeatCategory, string> = {
  STANDARD: 'border-gray-200 text-gray-700 bg-gray-50',
  PREMIUM: 'border-sky-200 text-sky-700 bg-sky-50',
  VIP: 'border-amber-300 text-amber-800 bg-amber-50',
};

export default function TheatreSeatMap2D({
  layout,
  seatStatusMap,
  selectedSeatIds,
  priceByCategory,
  maxSelectable = 6,
  onToggleSeat,
}: TheatreSeatMap2DProps) {
  const selectedSet = useMemo(() => new Set(selectedSeatIds), [selectedSeatIds]);
  const seatButtonRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const seatsByRow = useMemo(() => {
    const grouped: Record<string, HallSeatConfig[]> = {};
    for (const row of layout.rows) {
      grouped[row.row] = [];
    }
    for (const seat of layout.seats) {
      if (!grouped[seat.row]) {
        grouped[seat.row] = [];
      }
      grouped[seat.row].push(seat);
    }
    for (const rowKey of Object.keys(grouped)) {
      grouped[rowKey].sort((a, b) => a.number - b.number);
    }
    return grouped;
  }, [layout]);

  const handleSeatKeyDown = (
    e: React.KeyboardEvent<HTMLButtonElement>,
    rowIndex: number,
    colIndex: number
  ) => {
    let nextRow = rowIndex;
    let nextCol = colIndex;

    if (e.key === 'ArrowRight') nextCol += 1;
    else if (e.key === 'ArrowLeft') nextCol -= 1;
    else if (e.key === 'ArrowDown') nextRow += 1;
    else if (e.key === 'ArrowUp') nextRow -= 1;
    else if (e.key === 'Home') nextCol = 0;
    else if (e.key === 'End') {
      const rowKey = layout.rows[rowIndex]?.row;
      nextCol = (seatsByRow[rowKey]?.length ?? 1) - 1;
    } else {
      return;
    }

    e.preventDefault();
    const targetRowMeta = layout.rows[nextRow];
    if (!targetRowMeta) return;
    const targetRowSeats = seatsByRow[targetRowMeta.row];
    if (!targetRowSeats) return;
    const clampedCol = Math.max(0, Math.min(targetRowSeats.length - 1, nextCol));
    const targetSeat = targetRowSeats[clampedCol];
    if (targetSeat) {
      seatButtonRefs.current[targetSeat.id]?.focus();
    }
  };

  const stats = useMemo(() => {
    let available = 0;
    let held = 0;
    let booked = 0;
    for (const seat of layout.seats) {
      const status = seatStatusMap[seat.id] ?? 'available';
      if (status === 'booked') booked++;
      else if (status === 'held') held++;
      else available++;
    }
    return { available, held, booked, total: layout.seats.length };
  }, [layout.seats, seatStatusMap]);

  return (
    <div className="border border-gray-200 bg-white rounded-2xl p-4 sm:p-6 shadow-sm select-none">
      {/* Screen Indicator */}
      <div className="mb-6 flex flex-col items-center">
        <div className="w-full max-w-xl h-2.5 bg-gradient-to-r from-gray-200 via-blue-500 to-gray-200 rounded-full shadow-[0_6px_18px_rgba(13,110,253,0.18)] transition-all duration-300" />
        <span className="mt-2 text-[10px] font-bold tracking-[0.3em] text-gray-500 uppercase">
          Screen ({layout.screen.width}m × {layout.screen.height}m)
        </span>
      </div>

      {/* Category Price Legend */}
      <div className="mb-5 flex flex-wrap items-center justify-center gap-2 sm:gap-3 text-[11px] font-semibold">
        {(['STANDARD', 'PREMIUM', 'VIP'] as SeatCategory[]).map((cat) => (
          <div
            key={cat}
            className={`px-2.5 py-1 border rounded-md ${CATEGORY_BADGE[cat]}`}
          >
            <span className="font-bold">{cat}</span>
            <span className="mx-1.5 opacity-50">·</span>
            <span>₹{priceByCategory[cat]}</span>
          </div>
        ))}
      </div>

      {/* Mobile Swipe Hint */}
      <div className="mb-2 text-center text-[10px] font-semibold text-gray-400 sm:hidden">
        Swipe horizontally to view all seats →
      </div>

      {/* Scrollable Seat Grid for Mobile & Desktop */}
      <div className="overflow-x-auto pb-2" role="grid" aria-label="Theatre Seat Map (use arrow keys to navigate)">
        <div className="sr-only" aria-live="polite">
          {selectedSeatIds.length > 0
            ? `Selected seats: ${selectedSeatIds.join(', ')}`
            : 'No seats selected'}
        </div>
        <div className="min-w-[540px] max-w-3xl mx-auto space-y-2">
          {layout.rows.map((rowMeta, rowIdx) => {
            const rowSeats = seatsByRow[rowMeta.row] || [];
            const rowCategory = rowSeats[0]?.category ?? 'STANDARD';

            return (
              <div
                key={rowMeta.row}
                role="row"
                className="flex items-center justify-between gap-2"
              >
                <div className="sticky left-0 z-10 bg-white/95 w-7 shrink-0 text-center text-xs font-bold text-gray-400">
                  {rowMeta.row}
                </div>

                <div className="flex flex-1 items-center justify-center gap-1 sm:gap-1.5">
                  {rowSeats.map((seat, idx) => {
                    const status = seatStatusMap[seat.id] ?? 'available';
                    const isSelected = selectedSet.has(seat.id);
                    const isDisabled =
                      status === 'booked' ||
                      status === 'held' ||
                      (!isSelected && selectedSeatIds.length >= maxSelectable);

                    const hasAisleBefore = idx === 4 || idx === 11;

                    let seatClass =
                      'bg-white text-gray-600 border-gray-300 hover:border-blue-500 hover:bg-blue-50/40';
                    if (status === 'booked') {
                      seatClass =
                        'bg-gray-100 text-gray-300 border-gray-200 cursor-not-allowed line-through';
                    } else if (status === 'held') {
                      seatClass =
                        'bg-orange-50 text-orange-600 border-orange-300 cursor-not-allowed';
                    } else if (isSelected) {
                      seatClass =
                        'bg-[#0D6EFD] text-white border-[#0D6EFD] font-extrabold scale-[1.06] shadow-[0_0_10px_rgba(13,110,253,0.35)]';
                    } else if (rowCategory === 'VIP') {
                      seatClass =
                        'bg-amber-50 text-amber-800 border-amber-300 hover:border-amber-500 hover:bg-amber-100';
                    } else if (rowCategory === 'PREMIUM') {
                      seatClass =
                        'bg-sky-50 text-sky-800 border-sky-300 hover:border-sky-500 hover:bg-sky-100';
                    }

                    return (
                      <React.Fragment key={seat.id}>
                        {hasAisleBefore && <div className="w-3 sm:w-5 shrink-0" />}
                        <button
                          ref={(el) => {
                            seatButtonRefs.current[seat.id] = el;
                          }}
                          type="button"
                          onClick={() => !isDisabled && onToggleSeat(seat.id)}
                          onKeyDown={(e) => handleSeatKeyDown(e, rowIdx, idx)}
                          aria-disabled={isDisabled}
                          aria-label={`Seat ${seat.id}, ${seat.category}, ₹${priceByCategory[seat.category]}, ${isSelected ? 'selected' : status}`}
                          aria-pressed={isSelected}
                          title={`${seat.id} · ${seat.category} · ₹${priceByCategory[seat.category]} (${status})`}
                          className={`h-8 w-8 sm:h-9 sm:w-9 border rounded-md text-[10px] font-bold flex items-center justify-center transition-all duration-200 ease-out active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D6EFD] focus-visible:ring-offset-1 cursor-pointer ${seatClass}`}
                        >
                          {seat.number}
                        </button>
                      </React.Fragment>
                    );
                  })}
                </div>

                <div className="sticky left-0 z-10 bg-white/95 w-7 shrink-0 text-center text-xs font-bold text-gray-400">
                  {rowMeta.row}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Status Legend */}
      <div className="mt-6 pt-4 border-t border-gray-100 flex flex-wrap items-center justify-between gap-3 text-[11px] font-semibold">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-1.5">
            <span className="w-3.5 h-3.5 border border-gray-300 bg-white rounded-xs inline-block" />
            <span className="text-gray-600">Available ({stats.available})</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3.5 h-3.5 border border-[#0D6EFD] bg-[#0D6EFD] rounded-xs inline-block" />
            <span className="text-gray-900">Selected ({selectedSeatIds.length})</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3.5 h-3.5 border border-orange-300 bg-orange-50 rounded-xs inline-block" />
            <span className="text-gray-600">Held ({stats.held})</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3.5 h-3.5 border border-gray-200 bg-gray-100 rounded-xs inline-block" />
            <span className="text-gray-600">Booked ({stats.booked})</span>
          </div>
        </div>
        <div className="text-gray-500">
          {stats.total} seats · Max {maxSelectable} per hold
        </div>
      </div>
    </div>
  );
}
