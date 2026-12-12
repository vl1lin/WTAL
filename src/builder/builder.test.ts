/**
 * Тесты построителя: столбцы таблицы графика.
 */
import { describe, expect, it } from "vitest";
import { chartColumnIds } from "./BuilderView";
import { newChart } from "../core/factory";

describe("chartColumnIds", () => {
  it("X серии перед её Y, без повторов", () => {
    const c = newChart("columns", "b", {
      xColumn: "x1",
      yColumns: [
        { columnId: "y1", color: "#000", marker: "dot" },
        { columnId: "y2", color: "#000", marker: "dot", xColumnId: "x1" },
        { columnId: "y3", color: "#000", marker: "dot", xColumnId: "x2" },
      ],
    });
    expect(chartColumnIds(c)).toEqual(["x1", "y1", "y2", "x2", "y3"]);
  });
});

describe("удаление графика построителя", () => {
  it("удаляет график и его столбцы, общие столбцы остаются", async () => {
    const { useApp } = await import("../store");
    const st = useApp.getState();
    const sid = st.addBuilderStudy("b");
    const col = (id: string) => ({ id, name: id, quantity: "other" as const, unit: "-", cells: ["1", "2"] });
    const a = newChart("columns", sid, { xColumn: "x", yColumns: [{ columnId: "ya", color: "#000", marker: "dot" }] });
    const b = newChart("columns", sid, { xColumn: "x", yColumns: [{ columnId: "yb", color: "#000", marker: "dot" }] });
    st.builderAddData(sid, [col("x"), col("ya")], a);
    st.builderAddData(sid, [col("yb")], b);
    useApp.getState().removeChart(a.id);
    const s = useApp.getState().project.studies.find((x) => x.id === sid);
    expect(s?.columns.map((c) => c.id)).toEqual(["x", "yb"]);
    expect(useApp.getState().project.charts.some((c) => c.id === a.id)).toBe(false);
  });
});

describe("совмещённый график в построителе", () => {
  it("делит давление на дебит, приводит единицы и обнуляет каждую серию без сортировки X", async () => {
    const { buildChartData, seriesLegendName } = await import("../charts/series");
    const { toSI } = await import("../core/units");
    const { useApp } = await import("../store");
    const { combineBuilderSeries } = await import("./combinedChart");
    const st = useApp.getState();
    const studyId = st.addBuilderStudy("Данные");
    const col = (id: string, cells: string[]) => ({ id, name: id, quantity: "other" as const, unit: "-", cells });
    const firstX = col("t1", ["1", "2"]);
    const firstY = col("p1", ["10", "20"]);
    const secondX = col("t2", ["12", "24", "18", ""]);
    const secondY = col("p2", ["50", "90", "80", "100"]);
    const original = newChart("columns", studyId, {
      xColumn: firstX.id,
      yColumns: [{ columnId: firstY.id, color: "#000", marker: "line" }],
    });
    st.builderAddData(studyId, [firstX, firstY, secondX, secondY], original);
    const study = useApp.getState().project.studies.find((s) => s.id === studyId)!;
    const result = combineBuilderSeries(study, [
      { name: "КСД 1 · 178,932", xColumn: firstX, yColumn: firstY, timeUnit: "h", pressureUnit: "atm", rateM3s: toSI(100, "rate", "m3/d"), color: "#000" },
      { name: "Вторая", xColumn: secondX, yColumn: secondY, timeUnit: "min", pressureUnit: "atm", rateM3s: toSI(200, "rate", "m3/d"), color: "#f00" },
    ]);
    if ("error" in result) throw new Error(result.error);
    st.builderAddData(studyId, result.columns, result.chart);
    const project = useApp.getState().project;
    const data = buildChartData(result.chart, project);
    expect(data.yLabel).toBe("Относительное p/Q, атм/(м³/сут)");
    expect(data.series.map((s) => seriesLegendName(result.chart.kind, s.name))).toEqual(["КСД 1", "Вторая"]);
    expect(seriesLegendName("combined", "КСД 1 · Давление")).toBe("КСД 1 · Давление");
    expect(data.series.map((s) => s.marker)).toEqual(["dot", "dot"]);
    const legacy = {
      ...result.chart,
      yColumns: result.chart.yColumns?.map((y) => ({ ...y, marker: "line" as const })),
      seriesStyle: { [data.series[1]!.key]: { marker: "step" as const, color: "#123456" } },
    };
    expect(buildChartData(legacy, project).series.map((s) => [s.marker, s.color])).toEqual([["dot", "#000"], ["dot", "#123456"]]);
    expect(data.series[0]?.points).toEqual([{ x: 0, y: 0, row: 0 }, { x: 1, y: expect.closeTo(0.1), row: 1 }]);
    expect(data.series[1]?.points).toEqual([
      { x: 0, y: 0, row: 0 },
      { x: expect.closeTo(12 / Math.sqrt(60)), y: expect.closeTo(0.2), row: 1 },
      { x: expect.closeTo(6 / Math.sqrt(60)), y: expect.closeTo(0.15), row: 2 },
    ]);
    expect(buildChartData(original, project).series[0]?.points[1]).toEqual({ x: 2, y: 20, row: 1 });
    st.removeChart(result.chart.id);
    expect(useApp.getState().project.studies.find((s) => s.id === studyId)?.columns.map((c) => c.id))
      .toEqual([firstX.id, firstY.id, secondX.id, secondY.id]);
  });
});

describe("раскладка графиков в построителе", () => {
  it("переносит пятый график на следующий ряд в узкой области", async () => {
    const { tileCharts } = await import("../store");
    const charts = Array.from({ length: 5 }, () => newChart("columns", "b"));
    const wide = tileCharts(charts, { w: 940, h: 540 });
    const narrow = tileCharts(charts, { w: 600, h: 320 });

    expect(new Set(wide.map((c) => c.rect.x)).size).toBe(3);
    expect(new Set(narrow.map((c) => c.rect.x)).size).toBe(2);
    expect(narrow.every((c) => c.rect.x + c.rect.w <= 600)).toBe(true);
    expect(narrow[4]!.rect.y).toBeGreaterThan(320);
    expect(narrow[4]!.rect.h).toBeGreaterThanOrEqual(180);
  });
});
