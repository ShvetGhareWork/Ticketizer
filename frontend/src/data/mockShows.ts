import { TheatreShow } from '@/types/theatre';

export const MAX_SELECTABLE_SEATS = 6;

export const MOCK_SHOWS: TheatreShow[] = [
  {
    id: 'show-1',
    title: 'Dune: Part Two — IMAX Laser',
    startTime: '2026-12-26T19:30:00+05:30',
    hallId: 'hall-1',
    priceByCategory: {
      STANDARD: 220,
      PREMIUM: 340,
      VIP: 490,
    },
    heldSeatIds: ['D7', 'D8', 'F6', 'F7', 'H10'],
    bookedSeatIds: [
      'E6', 'E7', 'E8', 'E9',
      'F8', 'F9', 'F10',
      'G7', 'G8', 'G9',
      'H6', 'H7', 'H8',
      'I5', 'I6', 'I11', 'I12',
      'C5', 'C6',
    ],
  },
  {
    id: 'show-2',
    title: 'Interstellar — 10th Anniversary',
    startTime: '2026-12-26T22:15:00+05:30',
    hallId: 'hall-1',
    priceByCategory: {
      STANDARD: 200,
      PREMIUM: 310,
      VIP: 450,
    },
    heldSeatIds: ['E5', 'E6', 'G10', 'G11'],
    bookedSeatIds: [
      'D5', 'D6', 'D9', 'D10',
      'F5', 'F6', 'F7', 'F8', 'F9',
      'H7', 'H8', 'H9',
      'J8', 'J9',
    ],
  },
  {
    id: 'show-3',
    title: 'Blade Runner 2049 — Midnight Cut',
    startTime: '2026-12-27T00:30:00+05:30',
    hallId: 'hall-1',
    priceByCategory: {
      STANDARD: 180,
      PREMIUM: 280,
      VIP: 420,
    },
    heldSeatIds: ['C8', 'C9', 'I7'],
    bookedSeatIds: [
      'E7', 'E8',
      'G6', 'G7', 'G8',
      'H5', 'H6',
    ],
  },
];
