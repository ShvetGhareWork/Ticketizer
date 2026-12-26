import { HallLayout, HallRowConfig, HallSeatConfig, SeatCategory } from '@/types/theatre';

export interface GridLayoutOptions {
  hallId: string;
  name: string;
  rows: string[];
  cols: number[];
  isAisleCol?: (col: number) => boolean;
  isAisleRow?: (row: string) => boolean;
  getCategory: (row: string, col: number) => SeatCategory;
}

/**
 * Generates a 3D HallLayout from an existing show's 2D row/column grid,
 * keeping 2D and 3D seat IDs and aisle gaps 1:1 synchronized.
 */
export function buildHallLayoutFromGrid({
  hallId,
  name,
  rows,
  cols,
  isAisleCol,
  isAisleRow,
  getCategory,
}: GridLayoutOptions): HallLayout {
  const seatSpacing = 0.78;
  const aisleExtra = 0.65;

  // Precompute x-offsets centered around 0
  const rawX: number[] = [];
  let cursor = 0;
  for (let i = 0; i < cols.length; i++) {
    const col = cols[i];
    if (isAisleCol?.(col)) {
      cursor += aisleExtra;
      rawX.push(NaN);
    } else {
      rawX.push(cursor);
      cursor += seatSpacing;
    }
  }
  const validX = rawX.filter((v) => !Number.isNaN(v));
  const minX = validX.length ? Math.min(...validX) : 0;
  const maxX = validX.length ? Math.max(...validX) : 0;
  const centerOffset = (minX + maxX) / 2;

  const hallRows: HallRowConfig[] = [];
  const seats: HallSeatConfig[] = [];

  let zCursor = 4.6;
  let stepIdx = 0;

  for (const row of rows) {
    if (isAisleRow?.(row)) {
      zCursor += 1.05;
      continue;
    }

    const stepHeight = Number((stepIdx * 0.28).toFixed(2));
    const distanceFromScreen = Number(zCursor.toFixed(2));
    hallRows.push({ row, stepHeight, distanceFromScreen });

    cols.forEach((col, colIdx) => {
      if (isAisleCol?.(col)) return;
      const x = Number((rawX[colIdx] - centerOffset).toFixed(2));
      seats.push({
        id: `${row}${col}`,
        row,
        number: col,
        x,
        category: getCategory(row, col),
      });
    });

    zCursor += 1.18;
    stepIdx += 1;
  }

  const hallWidth = Math.max(12, Number((maxX - minX + 3.2).toFixed(1)));
  const screenWidth = Number(Math.min(hallWidth - 1.6, Math.max(10.5, hallWidth * 0.78)).toFixed(1));
  const screenHeight = Number((screenWidth * 0.44).toFixed(1));

  return {
    hallId,
    name,
    screen: {
      width: screenWidth,
      height: screenHeight,
      position: [0, Number((screenHeight / 2 + 0.7).toFixed(2)), 0],
    },
    rows: hallRows,
    seats,
  };
}
