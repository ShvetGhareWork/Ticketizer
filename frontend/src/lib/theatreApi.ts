import { HallLayout, SeatAvailabilityStatus, SeatCategory } from '@/types/theatre';

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, '') || 'http://localhost:8080';

export interface ApiShowSummary {
  id: string;
  title: string;
  startTime: string;
  hallId: string;
  priceByCategory: Record<SeatCategory, number>;
}

export interface ApiShowSeatsResponse {
  show: ApiShowSummary;
  layout: HallLayout;
  seatStatuses: Record<string, SeatAvailabilityStatus>;
}

export interface ApiBooking {
  id: string;
  showId: string;
  status: 'PENDING' | 'CONFIRMED' | 'FAILED' | 'EXPIRED';
  totalAmount: number;
  seatIds: string[];
  expiresAt: string;
}

export function getOrCreateGuestId(): string {
  if (typeof window === 'undefined') return 'guest-ssr';
  const key = 'ticketizer_guest_id';
  let id = localStorage.getItem(key);
  if (!id) {
    id =
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? `guest-${crypto.randomUUID()}`
        : `guest-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(key, id);
  }
  return id;
}

export async function fetchTheatreShows(): Promise<ApiShowSummary[]> {
  const res = await fetch(`${API_BASE}/api/v1/theatre/shows`, {
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`Failed to fetch shows (${res.status})`);
  return res.json();
}

export async function fetchShowSeats(showId: string): Promise<ApiShowSeatsResponse> {
  const res = await fetch(`${API_BASE}/api/v1/theatre/shows/${showId}/seats`, {
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`Failed to fetch seats (${res.status})`);
  return res.json();
}

export async function createSeatHold(
  showId: string,
  seatIds: string[],
  guestId: string
): Promise<ApiBooking> {
  const res = await fetch(`${API_BASE}/api/v1/theatre/shows/${showId}/holds`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Guest-Id': guestId,
    },
    body: JSON.stringify({ seatIds }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || `Hold failed (${res.status})`);
  }
  return res.json();
}

export async function payTheatreHold(
  holdId: string,
  guestId: string,
  idempotencyKey: string
): Promise<ApiBooking> {
  const res = await fetch(`${API_BASE}/api/v1/theatre/bookings/${holdId}/pay`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Guest-Id': guestId,
      'Idempotency-Key': idempotencyKey,
    },
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || `Payment failed (${res.status})`);
  }
  return res.json();
}
