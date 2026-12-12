import { describe, expect, it } from "vitest";
import { autoRoles, emptyProject, newChart } from "../core/factory";
import type { Column, Study } from "../core/types";
import { toSI } from "../core/units";
import { importProjectFile } from "../persist";
import { buildChartData } from "./series";

const column = (id: string, quantity: Column["quantity"], unit: string, values: number[]): Column => ({
  id, name: id, quantity, unit, cells: values.map(String),
});

function study(id: string, times: number[], pressures: number[], regimes: [number, number][] = []): Study {
  return autoRoles({
    id, name: id, roles: {}, rateRoles: {}, testType: "buildup", tpSeconds: 0, rateBeforeM3s: 0,
    columns: [column("t", "time", "h", times), column("p", "pressure", "atm", pressures)],
    rateColumns: [
      column("tq", "time", "h", regimes.map(([t]) => t)),
      column("q", "rate", "m3/d", regimes.map(([, q]) => q)),
    ],
  });
}

describe("обобщённый и совмещённый графики", () => {
  it("воспроизводит пример с одним дебитом из настроек исследования", () => {
    const s = { ...study("A", [1, 2], [10, 20]), rateBeforeM3s: toSI(100, "rate", "m3/d") };
    const data = buildChartData(newChart("generalized", s.id), { studies: [s] });
    expect(data.warning).toBeUndefined();
    expect(data.series[0]?.points).toEqual([{ x: 0, y: 0, row: 0 }, { x: 1, y: expect.closeTo(0.1), row: 1 }]);
  });

  it("сортирует измерения по времени и сшивает режимы при смене дебита и остановке", () => {
    const s = study("A", [6, 1, 2, 4, 3, 5], [95, 10, 20, 70, 50, 90], [[1, 100], [3, 200], [5, 0]]);
    const points = buildChartData(newChart("generalized", "A"), { studies: [s] }).series[0]?.points;
    expect(points).toEqual([
      { x: 0, y: 0, row: 1 },
      { x: 1, y: expect.closeTo(0.1), row: 2 },
      { x: 1, y: expect.closeTo(0.1), row: 4 },
      { x: 2, y: expect.closeTo(0.2), row: 3 },
      { x: 2, y: expect.closeTo(0.2), row: 5 },
      { x: 3, y: expect.closeTo(0.225), row: 0 },
    ]);
  });

  it("накладывает исследования с нуля и сохраняет порядок серий в проекте", () => {
    const a = study("A", [1, 2], [10, 20], [[1, 100]]);
    const b = study("B", [10, 13], [50, 42], [[10, 40]]);
    const c = study("C", [25, 30], [80, 95], [[25, 300]]);
    const chart = newChart("combined", a.id, { continuationStudyIds: ["C", "B"] });
    const project = emptyProject();
    const saved = importProjectFile(JSON.stringify({ ...project, studies: [...project.studies, a, b, c], charts: [...project.charts, chart] }));
    const restored = saved.charts.find((item) => item.id === chart.id)!;
    expect(restored.continuationStudyIds).toEqual(["C", "B"]);
    const data = buildChartData(restored, saved);
    expect(data.series.map((s) => s.name)).toEqual(["A", "C", "B"]);
    expect(data.series.every((s) => s.marker === "dot")).toBe(true);
    expect(data.series[1]?.points[0]).toMatchObject({ x: 0, y: 0 });
    expect(data.series[2]?.points[0]).toMatchObject({ x: 0, y: 0 });
    expect(data.series[2]?.points[1]).toMatchObject({ x: Math.sqrt(3), y: expect.closeTo(-0.2) });
  });

  it("делит приращение каждого исследования на введённый дебит и сохраняет нормировки", () => {
    const a = study("A", [1, 2, 3], [10, 20, 30], [[0, 600], [1, 900]]);
    const b = study("B", [10, 12], [50, 90]);
    const chart = newChart("combined", a.id, {
      continuationStudyIds: ["B"],
      rateOverridesM3s: { A: toSI(100, "rate", "m3/d"), B: toSI(200, "rate", "m3/d") },
    });
    const project = emptyProject();
    const saved = importProjectFile(JSON.stringify({ ...project, studies: [...project.studies, a, b], charts: [...project.charts, chart] }));
    const restored = saved.charts.find((item) => item.id === chart.id)!;
    expect(restored.rateOverridesM3s).toEqual(chart.rateOverridesM3s);
    const data = buildChartData(restored, saved);
    expect(data.warning).toBeUndefined();
    expect(data.series[0]?.points).toEqual([
      { x: 0, y: 0, row: 0 },
      { x: expect.closeTo(2 * Math.sqrt(2) - 1), y: expect.closeTo(0.1), row: 1 },
      { x: expect.closeTo(2 * Math.sqrt(3) + Math.sqrt(2) - 2), y: expect.closeTo(0.2), row: 2 },
    ]);
    expect(data.series[1]?.points).toEqual([
      { x: 0, y: 0, row: 0 },
      { x: Math.sqrt(2), y: expect.closeTo(0.2), row: 1 },
    ]);
  });

  it("объясняет отсутствие дебита и не строит неполную совмещённую кривую", () => {
    const a = study("A", [1, 2], [10, 20], [[1, 100]]);
    const b = study("B", [10, 13], [50, 42], [[10, 0]]);
    const chart = newChart("combined", a.id, { continuationStudyIds: ["B"] });
    const data = buildChartData(chart, { studies: [a, b] });
    expect(data.series).toEqual([]);
    expect(data.warning).toContain("«B». Не задан ненулевой дебит");
  });
});
