'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  Box,
  Calendar,
  CheckCircle2,
  Clock,
  CreditCard,
  Eye,
  Grid3X3,
  Image as ImageIcon,
  Loader2,
  Ticket,
  Trash2,
} from 'lucide-react';
import Header from '@/components/Header';
import hallLayoutData from '@/data/hallLayout.json';
import { MAX_SELECTABLE_SEATS, MOCK_SHOWS } from '@/data/mockShows';
import TheatreSeatMap2D from '@/components/theatre/TheatreSeatMap2D';
import TheatrePictorialView from '@/components/theatre/TheatrePictorialView';
import WebGLSafeHall from '@/components/theatre/WebGLSafeHall';
import {
  ApiBooking,
  ApiShowSummary,
  createSeatHold,
  fetchShowSeats,
  fetchTheatreShows,
  getOrCreateGuestId,
  payTheatreHold,
} from '@/lib/theatreApi';
import {
  HallLayout,
  HallSeatConfig,
  SeatAvailabilityStatus,
} from '@/types/theatre';

const TheatreHall3D = dynamic(
  () => import('@/components/theatre/TheatreHall3D'),
  {
    ssr: false,
    loading: () => (
      <div className="border border-gray-200 bg-[#eef2f6] h-[420px] sm:h-[520px] rounded-xl flex items-center justify-center">
        <div className="text-xs font-bold text-blue-600 animate-pulse uppercase tracking-wider">
          Loading 3D Hall...
        </div>
      </div>
    ),
  }
);

const defaultLayout = hallLayoutData as HallLayout;

export default function TheatreBookingPage() {
  const [shows, setShows] = useState<ApiShowSummary[]>(
    MOCK_SHOWS.map((s) => ({
      id: s.id,
      title: s.title,
      startTime: s.startTime,
      hallId: s.hallId,
      priceByCategory: s.priceByCategory,
    }))
  );
  const [layout, setLayout] = useState<HallLayout>(defaultLayout);
  const [selectedShowId, setSelectedShowId] = useState<string>(MOCK_SHOWS[0].id);
  const [liveSeatStatuses, setLiveSeatStatuses] = useState<Record<string, SeatAvailabilityStatus> | null>(null);
  const [isLiveApi, setIsLiveApi] = useState<boolean>(false);

  const [selectedSeatIds, setSelectedSeatIds] = useState<string[]>([]);
  const [notice, setNotice] = useState<{ type: 'info' | 'error' | 'success'; text: string } | null>(null);
  const [viewMode, setViewMode] = useState<'2d' | '3d' | 'pictorial'>('2d');
  const [previewSeatId, setPreviewSeatId] = useState<string | null>(null);

  const [activeHold, setActiveHold] = useState<ApiBooking | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number>(0);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [confirmedBooking, setConfirmedBooking] = useState<ApiBooking | null>(null);

  // Load shows from backend (with graceful fallback to mock shows)
  useEffect(() => {
    let cancelled = false;
    fetchTheatreShows()
      .then((data) => {
        if (!cancelled && data.length > 0) {
          setShows(data);
          setIsLiveApi(true);
        }
      })
      .catch(() => {
        if (!cancelled) setIsLiveApi(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const refreshSeats = useCallback(async (showId: string) => {
    try {
      const data = await fetchShowSeats(showId);
      if (data.layout) setLayout(data.layout);
      setLiveSeatStatuses(data.seatStatuses);
      setIsLiveApi(true);
    } catch {
      setIsLiveApi(false);
    }
  }, []);

  // Poll seat statuses every 4 seconds when tab is visible
  useEffect(() => {
    refreshSeats(selectedShowId);
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        refreshSeats(selectedShowId);
      }
    }, 4000);
    return () => clearInterval(interval);
  }, [selectedShowId, refreshSeats]);

  // Countdown timer for active hold
  useEffect(() => {
    if (!activeHold || activeHold.status !== 'PENDING') {
      setSecondsLeft(0);
      return;
    }

    const updateRemaining = () => {
      const diff = Math.max(0, Math.floor((new Date(activeHold.expiresAt).getTime() - Date.now()) / 1000));
      setSecondsLeft(diff);
      if (diff <= 0) {
        setActiveHold(null);
        setIdempotencyKey(null);
        setNotice({ type: 'error', text: 'Your 5-minute seat hold expired. Please select seats again.' });
        refreshSeats(selectedShowId);
      }
    };

    updateRemaining();
    const timer = setInterval(updateRemaining, 1000);
    return () => clearInterval(timer);
  }, [activeHold, selectedShowId, refreshSeats]);

  const activeShow = useMemo(
    () => shows.find((s) => s.id === selectedShowId) ?? shows[0],
    [shows, selectedShowId]
  );

  const seatById = useMemo(() => {
    const map: Record<string, HallSeatConfig> = {};
    for (const seat of layout.seats) {
      map[seat.id] = seat;
    }
    return map;
  }, [layout.seats]);

  const seatStatusMap = useMemo(() => {
    if (liveSeatStatuses) return liveSeatStatuses;
    const mock = MOCK_SHOWS.find((m) => m.id === selectedShowId) ?? MOCK_SHOWS[0];
    const map: Record<string, SeatAvailabilityStatus> = {};
    for (const seat of layout.seats) map[seat.id] = 'available';
    for (const id of mock.heldSeatIds) if (map[id]) map[id] = 'held';
    for (const id of mock.bookedSeatIds) if (map[id]) map[id] = 'booked';
    return map;
  }, [liveSeatStatuses, selectedShowId, layout.seats]);

  const handleSelectShow = (showId: string) => {
    setSelectedShowId(showId);
    setSelectedSeatIds([]);
    setNotice(null);
    setPreviewSeatId(null);
    setActiveHold(null);
    setConfirmedBooking(null);
  };

  const handleToggleSeat = (seatId: string) => {
    if (activeHold) return;
    const status = seatStatusMap[seatId] ?? 'available';
    if (status !== 'available') return;

    setSelectedSeatIds((prev) => {
      if (prev.includes(seatId)) {
        setNotice(null);
        if (previewSeatId === seatId) setPreviewSeatId(null);
        return prev.filter((id) => id !== seatId);
      }
      if (prev.length >= MAX_SELECTABLE_SEATS) {
        setNotice({ type: 'info', text: `You can select up to ${MAX_SELECTABLE_SEATS} seats per hold.` });
        return prev;
      }
      setNotice(null);
      return [...prev, seatId];
    });
  };

  const totalAmount = useMemo(() => {
    return selectedSeatIds.reduce((sum, id) => {
      const seat = seatById[id];
      if (!seat) return sum;
      return sum + activeShow.priceByCategory[seat.category];
    }, 0);
  }, [selectedSeatIds, seatById, activeShow]);

  const handleHoldSeats = async () => {
    if (!selectedSeatIds.length || isSubmitting) return;
    setIsSubmitting(true);
    setNotice(null);
    const guestId = getOrCreateGuestId();
    const newIdempotencyKey =
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `idem-${Date.now()}`;

    try {
      const hold = await createSeatHold(selectedShowId, selectedSeatIds, guestId);
      setActiveHold(hold);
      setIdempotencyKey(newIdempotencyKey);
      setConfirmedBooking(null);
      refreshSeats(selectedShowId);
    } catch (err) {
      if (!isLiveApi) {
        // Offline local demo fallback when backend is not running
        setActiveHold({
          id: `demo-hold-${Date.now()}`,
          showId: selectedShowId,
          status: 'PENDING',
          totalAmount,
          seatIds: selectedSeatIds,
          expiresAt: new Date(Date.now() + 5 * 60 * 1000).toISOString(),
        });
        setIdempotencyKey(newIdempotencyKey);
      } else {
        setNotice({
          type: 'error',
          text: err instanceof Error ? err.message : 'Failed to hold seats.',
        });
        refreshSeats(selectedShowId);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDemoPay = async () => {
    if (!activeHold || !idempotencyKey || isSubmitting) return;
    setIsSubmitting(true);
    setNotice(null);
    const guestId = getOrCreateGuestId();

    try {
      if (activeHold.id.startsWith('demo-hold-')) {
        setConfirmedBooking({ ...activeHold, status: 'CONFIRMED' });
        setActiveHold(null);
        setSelectedSeatIds([]);
        setNotice({ type: 'success', text: 'Demo payment complete (local demo mode).' });
        return;
      }

      const confirmed = await payTheatreHold(activeHold.id, guestId, idempotencyKey);
      setConfirmedBooking(confirmed);
      setActiveHold(null);
      setSelectedSeatIds([]);
      setNotice({ type: 'success', text: `Demo booking confirmed! Ref: ${confirmed.id.slice(0, 8)}` });
      refreshSeats(selectedShowId);
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Demo payment failed.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const formattedTime = useMemo(() => {
    return new Date(activeShow.startTime).toLocaleString('en-IN', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  }, [activeShow.startTime]);

  const formatCountdown = (secs: number) => {
    const m = Math.floor(secs / 60).toString().padStart(2, '0');
    const s = (secs % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-gray-900 flex flex-col">
      <Header />

      {/* Main Content */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-3 sm:px-6 py-5 pb-44 sm:pb-36 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg sm:text-xl font-extrabold tracking-tight text-gray-900">
                {layout.name}
              </h1>
              <span className="px-2 py-0.5 text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200 rounded">
                DEMO
              </span>
              <span
                className={`px-2 py-0.5 text-[10px] font-bold rounded border ${
                  isLiveApi
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-gray-100 text-gray-600 border-gray-200'
                }`}
              >
                {isLiveApi ? 'LIVE API' : 'LOCAL MOCK'}
              </span>
            </div>
            <p className="text-xs text-gray-500">
              {layout.seats.length} Seats · Select seats or preview your view in 3D
            </p>
          </div>
        </div>

        {/* Show Picker */}
        <section aria-label="Select Show" className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {shows.map((show) => {
            const isActive = show.id === activeShow.id;
            const timeLabel = new Date(show.startTime).toLocaleTimeString('en-IN', {
              hour: '2-digit',
              minute: '2-digit',
            });
            return (
              <button
                key={show.id}
                type="button"
                onClick={() => handleSelectShow(show.id)}
                className={`text-left p-4 border rounded-xl transition-all duration-200 ease-out cursor-pointer ${
                  isActive
                    ? 'border-[#0D6EFD] bg-white shadow-md ring-1 ring-[#0D6EFD]/20'
                    : 'border-gray-200 bg-white hover:border-gray-300 shadow-sm'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-xs sm:text-sm font-bold text-gray-900 leading-snug">
                    {show.title}
                  </span>
                  <span className="shrink-0 text-[11px] font-bold px-2 py-0.5 bg-blue-50 border border-blue-200 text-blue-700 rounded">
                    {timeLabel}
                  </span>
                </div>
                <div className="mt-2 flex items-center gap-3 text-[11px] text-gray-500 font-medium">
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="w-3 h-3" />
                    {new Date(show.startTime).toLocaleDateString('en-IN', {
                      day: 'numeric',
                      month: 'short',
                    })}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    From ₹{show.priceByCategory.STANDARD}
                  </span>
                </div>
              </button>
            );
          })}
        </section>

        {/* Active Show Banner + View Mode Toggle */}
        <div className="border border-gray-200 bg-white rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs shadow-sm">
          <div className="flex flex-wrap items-center gap-3">
            <div>
              <span className="text-gray-500 font-semibold">SHOW: </span>
              <span className="text-gray-900 font-bold">{activeShow.title}</span>
            </div>
            <span className="text-blue-600 font-semibold">{formattedTime}</span>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-between sm:justify-end">
            {selectedSeatIds.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setViewMode('3d');
                  setPreviewSeatId(selectedSeatIds[0]);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 transition-all duration-200 cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5" />
                Preview View ({selectedSeatIds[0]})
              </button>
            )}

            <div
              role="tablist"
              aria-label="Hall View Mode"
              className="inline-flex flex-wrap bg-[#F0F4F8] border border-gray-200 rounded-lg p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === '2d'}
                onClick={() => {
                  setViewMode('2d');
                  setPreviewSeatId(null);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold transition-all duration-200 cursor-pointer ${
                  viewMode === '2d'
                    ? 'bg-white text-[#0D6EFD] shadow-sm'
                    : 'text-gray-500 hover:text-gray-900'
                }`}
              >
                <Grid3X3 className="w-3.5 h-3.5" />
                2D Map
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === '3d'}
                onClick={() => setViewMode('3d')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold transition-all duration-200 cursor-pointer ${
                  viewMode === '3d'
                    ? 'bg-white text-[#0D6EFD] shadow-sm'
                    : 'text-gray-500 hover:text-gray-900'
                }`}
              >
                <Box className="w-3.5 h-3.5" />
                3D Hall
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'pictorial'}
                onClick={() => {
                  setViewMode('pictorial');
                  setPreviewSeatId(null);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold transition-all duration-200 cursor-pointer ${
                  viewMode === 'pictorial'
                    ? 'bg-white text-[#0D6EFD] shadow-sm'
                    : 'text-gray-500 hover:text-gray-900'
                }`}
              >
                <ImageIcon className="w-3.5 h-3.5" />
                Pictorial
              </button>
            </div>
          </div>
        </div>

        {notice && (
          <div
            role="alert"
            className={`rounded-xl px-4 py-2.5 text-xs font-semibold border transition-opacity duration-200 ${
              notice.type === 'error'
                ? 'border-red-200 bg-red-50 text-red-700'
                : notice.type === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  : 'border-amber-300 bg-amber-50 text-amber-800'
            }`}
          >
            {notice.text}
          </div>
        )}

        {/* Confirmed Demo Booking Banner */}
        {confirmedBooking && (
          <div className="border border-emerald-200 bg-white rounded-2xl p-5 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <h2 className="text-sm font-extrabold text-gray-900">
                  Demo Booking Confirmed
                </h2>
                <p className="text-xs text-gray-600 mt-0.5">
                  Seats: <span className="font-bold">{confirmedBooking.seatIds.join(', ')}</span> ·
                  Total Paid: <span className="font-bold">₹{confirmedBooking.totalAmount}</span> ·
                  Booking ID: <span className="font-mono">{confirmedBooking.id}</span>
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setConfirmedBooking(null)}
              className="px-4 py-2 text-xs font-bold border border-gray-200 rounded-lg hover:bg-gray-50 cursor-pointer"
            >
              Book More
            </button>
          </div>
        )}

        {/* 2D Map, Lazy-Loaded 3D Hall, or Photorealistic Pictorial View */}
        <div className="transition-opacity duration-200">
          {viewMode === '2d' ? (
            <TheatreSeatMap2D
              layout={layout}
              seatStatusMap={seatStatusMap}
              selectedSeatIds={selectedSeatIds}
              priceByCategory={activeShow.priceByCategory}
              maxSelectable={MAX_SELECTABLE_SEATS}
              onToggleSeat={handleToggleSeat}
            />
          ) : viewMode === 'pictorial' ? (
            <TheatrePictorialView
              layout={layout}
              seatStatusMap={seatStatusMap}
              selectedSeatIds={selectedSeatIds}
              priceByCategory={activeShow.priceByCategory}
              showTitle={activeShow.title}
              onToggleSeat={handleToggleSeat}
            />
          ) : (
            <WebGLSafeHall
              fallback2D={
                <TheatreSeatMap2D
                  layout={layout}
                  seatStatusMap={seatStatusMap}
                  selectedSeatIds={selectedSeatIds}
                  priceByCategory={activeShow.priceByCategory}
                  maxSelectable={MAX_SELECTABLE_SEATS}
                  onToggleSeat={handleToggleSeat}
                />
              }
            >
              <TheatreHall3D
                layout={layout}
                seatStatusMap={seatStatusMap}
                selectedSeatIds={selectedSeatIds}
                priceByCategory={activeShow.priceByCategory}
                onToggleSeat={handleToggleSeat}
                previewSeatId={previewSeatId}
                onChangePreviewSeat={setPreviewSeatId}
              />
            </WebGLSafeHall>
          )}
        </div>
      </main>

      {/* Sticky Bottom Summary / Demo Payment Bar */}
      <footer className="fixed bottom-0 inset-x-0 border-t border-gray-200 bg-white/95 backdrop-blur px-4 sm:px-6 py-3 z-20 shadow-[0_-4px_20px_rgba(0,0,0,0.05)]">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          {activeHold ? (
            <>
              <div className="flex flex-wrap items-center gap-3">
                <span className="px-2.5 py-1 text-xs font-bold bg-amber-50 border border-amber-300 text-amber-800 rounded-md">
                  HOLD EXPIRES IN {formatCountdown(secondsLeft)}
                </span>
                <span className="text-xs font-semibold text-gray-700">
                  Seats: <span className="font-bold">{activeHold.seatIds.join(', ')}</span>
                </span>
              </div>
              <div className="flex items-center justify-between sm:justify-end gap-4">
                <div className="text-right">
                  <div className="text-[10px] font-bold text-gray-400 uppercase">
                    Server Total
                  </div>
                  <div className="text-lg font-extrabold text-[#0D6EFD]">
                    ₹{activeHold.totalAmount}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleDemoPay}
                  disabled={isSubmitting}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-xs font-bold uppercase tracking-wider bg-emerald-600 text-white hover:bg-emerald-700 disabled:bg-gray-300 transition-all duration-200 cursor-pointer"
                >
                  {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <CreditCard className="w-4 h-4" />}
                  Complete Demo Pay
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2 min-h-[28px]">
                <Ticket className="w-4 h-4 text-[#0D6EFD] shrink-0" />
                {selectedSeatIds.length === 0 ? (
                  <span className="text-xs font-medium text-gray-500">
                    Select up to {MAX_SELECTABLE_SEATS} seats on the map or 3D hall
                  </span>
                ) : (
                  <>
                    <span className="text-xs font-semibold text-gray-700">
                      Selected ({selectedSeatIds.length}):
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {selectedSeatIds.map((id) => (
                        <button
                          key={id}
                          type="button"
                          onClick={() => handleToggleSeat(id)}
                          className="px-2 py-0.5 text-[11px] font-bold bg-blue-50 border border-blue-200 text-blue-700 rounded hover:bg-blue-100 transition-colors duration-150 cursor-pointer"
                          title="Click to deselect"
                        >
                          {id} ×
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedSeatIds([]);
                        setNotice(null);
                        setPreviewSeatId(null);
                      }}
                      className="ml-1 inline-flex items-center gap-1 text-[11px] font-semibold text-gray-400 hover:text-red-600 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      Clear
                    </button>
                  </>
                )}
              </div>

              <div className="flex items-center justify-between sm:justify-end gap-4">
                <div className="text-right">
                  <div className="text-[10px] font-bold text-gray-400 uppercase">
                    Total
                  </div>
                  <div className="text-lg font-extrabold text-[#0D6EFD]">
                    ₹{totalAmount}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleHoldSeats}
                  disabled={selectedSeatIds.length === 0 || isSubmitting}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-xs font-bold uppercase tracking-wider bg-[#0D6EFD] text-white hover:bg-blue-700 disabled:bg-gray-200 disabled:text-gray-400 disabled:cursor-not-allowed transition-all duration-200 cursor-pointer"
                >
                  {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  Hold Seats ({selectedSeatIds.length})
                </button>
              </div>
            </>
          )}
        </div>
      </footer>
    </div>
  );
}
