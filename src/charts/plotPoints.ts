import { toAxis } from "./geometry";
import type { SeriesPoint } from "./series";

export interface PlotPoint extends SeriesPoint {
  index: number;
}

/** Координаты осей вычисляются один раз. byX позволяет искать точки в видимой области. */
export function indexPlotPoints(source: SeriesPoint[], xLog: boolean, yLog: boolean) {
  const points: PlotPoint[] = [];
  let ascending = true;
  let descending = true;
  source.forEach((p, index) => {
    const x = toAxis(p.x, xLog);
    const y = toAxis(p.y, yLog);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    const prev = points[points.length - 1];
    if (prev) {
      ascending &&= prev.x <= x;
      descending &&= prev.x >= x;
    }
    points.push({ x, y, row: p.row, index });
  });
  const byX = ascending ? points : points.slice().sort((a, b) => a.x - b.x);
  return { points, byX, monotone: ascending || descending, descending: !ascending && descending };
}

/** Полуинтервал индексов, включающий обе границы по X. */
export function plotRange(points: PlotPoint[], xmin: number, xmax: number): [number, number] {
  const bound = (x: number, includeEqual: boolean): number => {
    let lo = 0;
    let hi = points.length;
    while (lo < hi) {
      const mid = Math.floor((lo + hi) / 2);
      const value = points[mid]!.x;
      if (value < x || (includeEqual && value === x)) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  };
  return [bound(xmin, false), bound(xmax, true)];
}

/** Для плотной полилинии сохраняем края и экстремумы в каждом столбце пикселей. */
export function visitLinePoints(
  points: PlotPoint[],
  from: number,
  to: number,
  columnOf: (x: number) => number,
  visit: (point: PlotPoint, startsPath: boolean) => void,
): void {
  let prevIndex: number | undefined;
  let start = from;
  while (start < to) {
    const first = points[start]!;
    const column = columnOf(first.x);
    let low = first;
    let high = first;
    let last = first;
    let end = start + 1;
    for (; end < to; end++) {
      const p = points[end]!;
      if (p.index !== last.index + 1 || columnOf(p.x) !== column) break;
      if (p.y < low.y) low = p;
      if (p.y > high.y) high = p;
      last = p;
    }
    visit(first, prevIndex === undefined || prevIndex + 1 !== first.index);
    const before = low.index < high.index ? low : high;
    const after = before === low ? high : low;
    if (before !== first && before !== last) visit(before, false);
    if (after !== before && after !== first && after !== last) visit(after, false);
    if (last !== first) visit(last, false);
    prevIndex = last.index;
    start = end;
  }
}
