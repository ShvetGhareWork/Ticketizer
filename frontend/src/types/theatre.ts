export type SeatCategory = 'STANDARD' | 'PREMIUM' | 'VIP';

export type SeatAvailabilityStatus = 'available' | 'held' | 'booked';

export interface HallScreenConfig {
  width: number;
  height: number;
  position: [number, number, number];
}

export interface HallRowConfig {
  row: string;
  stepHeight: number;
  distanceFromScreen: number;
}

export interface HallSeatConfig {
  id: string;
  row: string;
  number: number;
  x: number;
  category: SeatCategory;
}

export interface HallLayout {
  hallId: string;
  name: string;
  screen: HallScreenConfig;
  rows: HallRowConfig[];
  seats: HallSeatConfig[];
}

export interface TheatreShow {
  id: string;
  title: string;
  startTime: string;
  hallId: string;
  priceByCategory: Record<SeatCategory, number>;
  heldSeatIds: string[];
  bookedSeatIds: string[];
}
