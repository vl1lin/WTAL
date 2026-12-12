import { COMBINED_X_LABEL, sheetOf } from "../charts/series";
import { newChart, uid } from "../core/factory";
import { relativeCombinedPoints } from "../core/generalized";
import type { ChartDef, Column, Study } from "../core/types";
import { fromSI, toSI } from "../core/units";

interface InputSeries {
  name: string;
  xColumn: Column;
  yColumn: Column;
  timeUnit: string; // единица под корнем, например h для √ч
  pressureUnit: string;
  rateM3s: number;
  color: string;
}

/** Наложить относительные серии MR Sup(√Δt) и давления из выгрузок. */
export function combineBuilderSeries(study: Study, input: InputSeries[]):
  { chart: ChartDef; columns: Column[] } | { error: string } {
  if (input.length < 2) return { error: "Выберите хотя бы две серии." };
  const sheet = sheetOf(study);
  const columns: Column[] = [];
  const yColumns: NonNullable<ChartDef["yColumns"]> = [];

  for (const { name, xColumn, yColumn, timeUnit, pressureUnit, rateM3s, color } of input) {
    const rate = fromSI(rateM3s, "rate", "m3/d");
    if (!Number.isFinite(rate) || rate === 0) return { error: `«${name}». Укажите ненулевой дебит.` };
    const xFactor = Math.sqrt(fromSI(toSI(1, "time", timeUnit), "time", "h"));
    const xs = sheet.numeric(xColumn.id);
    const ys = sheet.numeric(yColumn.id);
    const points: { x: number; y: number }[] = [];
    xs.forEach((x, i) => {
      const y = ys[i];
      if (y !== undefined && Number.isFinite(x) && Number.isFinite(y)) {
        points.push({ x: x * xFactor, y: fromSI(toSI(y, "pressure", pressureUnit), "pressure", "atm") });
      }
    });
    if (points.length < 2) return { error: `«${name}». Нужны хотя бы две числовые пары X и давления.` };
    const relative = relativeCombinedPoints(points, rate);
    const toColumn = (name: string, values: number[]): Column => ({
      id: uid(), name, quantity: "other", unit: "-", cells: values.map(String),
    });
    const outputX = toColumn(COMBINED_X_LABEL, relative.map((p) => p.x));
    const outputY = toColumn(name, relative.map((p) => p.y));
    columns.push(outputX, outputY);
    yColumns.push({ columnId: outputY.id, xColumnId: outputX.id, color, marker: "line" });
  }
  return { chart: newChart("combined", study.id, { xColumn: columns[0]!.id, yColumns }), columns };
}
