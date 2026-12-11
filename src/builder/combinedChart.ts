import { GENERALIZED_X_LABEL, sheetOf } from "../charts/series";
import { newChart, uid } from "../core/factory";
import { generalizedPoints } from "../core/generalized";
import type { ChartDef, Column, Study } from "../core/types";
import { fromSI } from "../core/units";
import { baseData } from "../core/welltest";

interface InputSeries {
  name: string;
  xColumn: Column;
  yColumn: Column;
  timeUnit: string;
  pressureUnit: string;
  rateM3s: number;
  color: string;
}

/** Сшить сырые серии времени и давления и сохранить результат в таблице построителя. */
export function combineBuilderSeries(study: Study, input: InputSeries[]):
  { chart: ChartDef; columns: Column[] } | { error: string } {
  if (input.length < 2) return { error: "Выберите хотя бы две серии." };
  const sheet = sheetOf(study);
  const columns: Column[] = [];
  const yColumns: NonNullable<ChartDef["yColumns"]> = [];
  const pressureRateFactor = fromSI(1, "pressure", "atm") / fromSI(1, "rate", "m3/d");
  let offsetX = 0;
  let offsetY = 0;

  for (const { name, xColumn, yColumn, timeUnit, pressureUnit, rateM3s, color } of input) {
    const source: Study = {
      ...study,
      columns: [
        { ...xColumn, quantity: "time", unit: timeUnit },
        { ...yColumn, quantity: "pressure", unit: pressureUnit },
      ],
      roles: { time: xColumn.id, pressure: yColumn.id },
      rateColumns: [],
      rateRoles: {},
    };
    const result = generalizedPoints(baseData(source, sheet), 0, rateM3s);
    if (!result.points) return { error: `«${name}». ${result.error}` };

    const x = result.points.map((p) => offsetX + fromSI(p.time_s, "time", "h"));
    const y = result.points.map((p) => offsetY + p.normalizedPressure * pressureRateFactor);
    offsetX = x[x.length - 1]!;
    offsetY = y[y.length - 1]!;
    const toColumn = (name: string, values: number[]): Column => ({
      id: uid(), name, quantity: "other", unit: "-", cells: values.map(String),
    });
    const outputX = toColumn(GENERALIZED_X_LABEL, x);
    const outputY = toColumn(name, y);
    columns.push(outputX, outputY);
    yColumns.push({ columnId: outputY.id, xColumnId: outputX.id, color, marker: "line" });
  }
  return { chart: newChart("combined", study.id, { xColumn: columns[0]!.id, yColumns }), columns };
}
