/**
 * Линии тренда по выделенным точкам и характеристики прямых.
 *
 * Схема:
 *   makeTrend(chart, data, seriesKey, rows, fit, …) → Partial<LineDef> (p1/p2 для прямой в осях + trend)
 *   lineStats(line, chart, data, selectedRows)    → уравнение, наклон, угол на экране, R²
 */
import type { ChartDef, FitType, LineDef } from "../core/types";
import { axisLineEquation, evalTrend, fitTrend, isFitPoint, trendEquation } from "../core/regression";
import { colIndex, colLetter } from "../core/formula";
import type { ChartData } from "./series";
import { lastFrames, toAxis } from "./geometry";

type Trend = NonNullable<LineDef["trend"]>;
type ChartAxes = Pick<ChartDef, "xLog" | "yLog">;

function fitPoints(chart: ChartAxes, data: ChartData, seriesKey: string, rows: number[], fit: FitType) {
  const selected = new Set(rows);
  return data.series.find((s) => s.key === seriesKey)?.points.filter(
    (p) => selected.has(p.row) && isFitPoint(p, fit, chart.xLog, chart.yLog),
  ) ?? [];
}

export function trendSamples(chart: ChartDef, data: ChartData, trend: Trend): NonNullable<Trend["samples"]> {
  return trend.samples ?? fitPoints(chart, data, trend.seriesKey, trend.rows, trend.fit).map((p) => [p.row, p.x, p.y]);
}

/** Точки тренда, которые ещё присутствуют в его исходной серии на графике. */
export function trendHighlightPoints(chart: ChartAxes, data: ChartData, trend: Trend) {
  if (!trend.samples) return fitPoints(chart, data, trend.seriesKey, trend.rows, trend.fit);
  const series = data.series.find((s) => s.key === trend.seriesKey);
  if (!series) return [];
  const samples = new Map(trend.samples.map((p) => [p[0], p]));
  return series.points.filter((p) => {
    const sample = samples.get(p.row);
    return sample !== undefined && sample[1] === p.x && sample[2] === p.y;
  });
}

function trendRowSpans(samples: NonNullable<Trend["samples"]>): [number, number][] {
  const rows = [...new Set(samples.map(([row]) => row))].sort((a, b) => a - b);
  const spans: [number, number][] = [];
  for (let i = 0; i < rows.length; i++) {
    const first = rows[i]!;
    let last = first;
    while (rows[i + 1] === last + 1) last = rows[++i]!;
    spans.push([first, last]);
  }
  return spans;
}

export function trendRowRanges(samples: NonNullable<Trend["samples"]>): string {
  return trendRowSpans(samples).map(([first, last]) => first === last ? String(first + 1) : `${first + 1}–${last + 1}`).join(", ");
}

/** Диапазоны X и Y для ряда точечной диаграммы по исходным данным в Excel. */
export function trendSeriesRanges(
  sheetName: string,
  firstCell: string,
  samples: NonNullable<Trend["samples"]>,
): { x: string; y: string } | null {
  const sheet = sheetName.trim();
  const cell = /^\$?([A-Z]{1,3})\$?([1-9]\d{0,6})$/i.exec(firstCell.trim());
  if (!sheet || !cell) return null;
  const x = colIndex(cell[1]!);
  const start = Number(cell[2]);
  const spans = trendRowSpans(samples);
  if (x >= 16_383 || !spans.length || spans[0]![0] < 0 || start + spans[spans.length - 1]![1] > 1_048_576) return null;
  const sheetRef = `'${sheet.replaceAll("'", "''")}'!`;

  const ref = (column: number): string => {
    const col = `$${colLetter(column)}$`;
    const ranges = spans.map(([first, last]) => first === last
      ? `${sheetRef}${col}${start + first}`
      : `${sheetRef}${col}${start + first}:${col}${start + last}`);
    return ranges.join(";");
  };
  return { x: ref(x), y: ref(x + 1) };
}

export function trendExcelRange(column: number, count: number): string {
  const letter = colLetter(column);
  return `$${letter}$2:$${letter}$${count + 1}`;
}

export function trendExcelTsv(chart: ChartDef, trend: Trend, samples: NonNullable<Trend["samples"]>): string {
  const xLog = trend.fit === "axis" && chart.xLog;
  const yLog = trend.fit === "axis" && chart.yLog;
  const fixed = trend.fixedSlope !== undefined;
  const fit = { fit: trend.fit, coeffs: trend.coeffs, r2: trend.r2, xLog: chart.xLog, yLog: chart.yLog };
  const header = [xLog ? "lg(X)" : "X", yLog ? "lg(Y)" : "Y"];
  if (fixed) header.push("Y тренда");
  const rows = samples.map(([, x, y]) => {
    const values = [toAxis(x, xLog), toAxis(y, yLog)];
    if (fixed) values.push(toAxis(evalTrend(fit, x), yLog));
    return values.map((v) => String(v).replace(".", ",")).join("\t");
  });
  return [header.join("\t"), ...rows].join("\n");
}

/**
 * Построить линию тренда.
 * @param chart график (оси)
 * @param data данные графика
 * @param seriesKey серия
 * @param rows выбранные строки
 * @param fit тип аппроксимации
 * @param degree степень полинома
 * @param fixedSlope фиксированный наклон (для axis/linear/power)
 * @returns поля прямой или строка с ошибкой
 */
export function makeTrend(
  chart: ChartDef,
  data: ChartData,
  seriesKey: string,
  rows: number[],
  fit: FitType,
  degree: number,
  fixedSlope?: number,
): Partial<LineDef> | string {
  const pts = fitPoints(chart, data, seriesKey, rows, fit);
  const t = fitTrend(pts, fit, { xLog: chart.xLog, yLog: chart.yLog, degree, fixedSlope });
  if (!t) return "Недостаточно подходящих точек для аппроксимации";
  const trend: Trend = { fit, degree, fixedSlope, seriesKey, rows, samples: pts.map((p) => [p.row, p.x, p.y]), coeffs: t.coeffs, r2: t.r2 };
  if (fit !== "axis") return { trend, p1: undefined, p2: undefined };
  const a = t.coeffs[0] ?? 0;
  const b = t.coeffs[1] ?? 0;
  let x0 = Infinity;
  let x1 = -Infinity;
  for (const p of pts) {
    const x = toAxis(p.x, chart.xLog);
    x0 = Math.min(x0, x);
    x1 = Math.max(x1, x);
  }
  return { trend, p1: { x: x0, y: a * x0 + b }, p2: { x: x1, y: a * x1 + b } };
}

export interface LineStats {
  equation: string;
  /** Наклон в координатах осей (на log-log — показатель степени). */
  slope: number | null;
  intercept: number | null;
  angleDeg: number | null;
  r2: number | null;
  points: number;
}

/**
 * Характеристики прямой.
 * @param l прямая
 * @param chart график
 * @param data данные графика
 * @param selected выделенные строки (для R² ручной прямой)
 * @returns уравнение, наклон, угол, R²
 */
export function lineStats(l: LineDef, chart: ChartDef, data: ChartData, selected: Set<number>): LineStats {
  if (l.curve) {
    return { equation: `Кривая через ${l.curve.length} узл.`, slope: null, intercept: null, angleDeg: null, r2: null, points: l.curve.length };
  }
  if (l.trend && l.trend.fit !== "axis") {
    const t = { fit: l.trend.fit, coeffs: l.trend.coeffs, r2: l.trend.r2, xLog: chart.xLog, yLog: chart.yLog };
    return { equation: trendEquation(t), slope: null, intercept: null, angleDeg: null, r2: l.trend.r2, points: trendSamples(chart, data, l.trend).length };
  }
  if (!l.p1 || !l.p2) return { equation: "—", slope: null, intercept: null, angleDeg: null, r2: null, points: 0 };
  const dx = l.p2.x - l.p1.x;
  const a = dx === 0 ? Number.POSITIVE_INFINITY : (l.p2.y - l.p1.y) / dx;
  const b = l.p1.y - a * l.p1.x;
  const f = lastFrames.get(chart.id);
  let angle: number | null = null;
  if (f) {
    const sx = f.px(l.p2.x) - f.px(l.p1.x);
    const sy = f.py(l.p1.y) - f.py(l.p2.y);
    angle = (Math.atan2(sy, sx) * 180) / Math.PI;
    if (angle > 90) angle -= 180;
    if (angle < -90) angle += 180;
  }
  let r2: number | null = l.trend ? l.trend.r2 : null;
  let points = l.trend ? trendSamples(chart, data, l.trend).length : 0;
  if (!l.trend && selected.size > 1 && Number.isFinite(a)) {
    // R² выделенных точек относительно этой прямой (по первой серии с выделенными точками).
    const s = data.series.find((x) => x.studyId === chart.studyId && x.points.some((p) => selected.has(p.row)));
    if (s) {
      const pts = s.points
        .filter((p) => selected.has(p.row))
        .map((p) => ({ x: toAxis(p.x, chart.xLog), y: toAxis(p.y, chart.yLog) }))
        .filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y));
      if (pts.length > 1) {
        const m = pts.reduce((acc, p) => acc + p.y, 0) / pts.length;
        let ssr = 0;
        let sst = 0;
        for (const p of pts) {
          ssr += (p.y - (a * p.x + b)) ** 2;
          sst += (p.y - m) ** 2;
        }
        r2 = sst === 0 ? null : 1 - ssr / sst;
        points = pts.length;
      }
    }
  }
  return {
    equation: Number.isFinite(a) ? axisLineEquation(a, b, chart.xLog, chart.yLog) : `x = ${l.p1.x}`,
    slope: Number.isFinite(a) ? a : null,
    intercept: Number.isFinite(a) ? b : null,
    angleDeg: angle,
    r2,
    points,
  };
}
