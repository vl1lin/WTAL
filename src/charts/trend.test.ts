import { describe, expect, it } from "vitest";
import { emptyProject, newChart } from "../core/factory";
import { validateProject } from "../persist";
import type { ChartData } from "./series";
import { makeTrend, trendExcelRange, trendExcelTsv, trendHighlightPoints, trendRowRanges, trendSamples, trendSeriesRanges } from "./trend";

describe("точки тренда для Excel", () => {
  it("сохраняет только использованные точки и экспортирует координаты регрессии", () => {
    const project = emptyProject();
    const chart = newChart("loglog", project.studies[0]!.id);
    const data: ChartData = {
      xLabel: "X", yLabel: "Y",
      series: [{ key: "s", name: "Серия", studyId: chart.studyId, marker: "cross", color: "#123456",
        points: [
          { row: 0, x: 1, y: 10 },
          { row: 1, x: 10, y: 100 },
          { row: 2, x: 0, y: 1000 },
          { row: 4, x: 100, y: 1000 },
        ] }],
    };
    const made = makeTrend(chart, data, "s", [0, 1, 2, 4], "axis", 1, 1);
    if (typeof made === "string" || !made.trend) throw Error("Нет тренда");
    chart.lines.push({ id: "l", name: "Тренд", color: "#000000", ...made });
    const saved = validateProject(JSON.parse(JSON.stringify({ ...project, charts: [...project.charts, chart] })));
    const trend = saved.charts.find((c) => c.id === chart.id)!.lines[0]!.trend!;
    const samples = trendSamples(chart, { ...data, series: [] }, trend);
    expect(samples).toEqual([[0, 1, 10], [1, 10, 100], [4, 100, 1000]]);
    expect(trendRowRanges(samples)).toBe("1–2, 5");
    expect(trendExcelRange(0, samples.length)).toBe("$A$2:$A$4");
    expect(trendExcelRange(1, samples.length)).toBe("$B$2:$B$4");
    expect(trendExcelTsv(chart, trend, samples)).toBe("lg(X)\tlg(Y)\tY тренда\n0\t1\t1\n1\t2\t2\n2\t3\t3");
  });
});

describe("диапазоны ряда для существующей таблицы Excel", () => {
  it("выдаёт две готовые строки без скобок и сохраняет пропуски между выбранными участками", () => {
    const spans = [[0, 113], [134, 151], [161, 167]] as const;
    const samples = spans.flatMap(([first, last]) =>
      Array.from({ length: last - first + 1 }, (_, i): [number, number, number] => [first + i, 0, 0]),
    );
    expect(trendSeriesRanges("Расчет площадей", "L250", samples)).toEqual({
      x: "'Расчет площадей'!$L$250:$L$363;'Расчет площадей'!$L$384:$L$401;'Расчет площадей'!$L$411:$L$417",
      y: "'Расчет площадей'!$M$250:$M$363;'Расчет площадей'!$M$384:$M$401;'Расчет площадей'!$M$411:$M$417",
    });
  });

  it("учитывает переход к следующему столбцу и кавычки в имени", () => {
    expect(trendSeriesRanges("Лист 'А'", "$z$52", [[3, 0, 0], [4, 1, 1]])).toEqual({
      x: "'Лист ''А'''!$Z$55:$Z$56",
      y: "'Лист ''А'''!$AA$55:$AA$56",
    });
    expect(trendSeriesRanges("Лист", "XFD1", [[0, 0, 0]])).toBeNull();
    expect(trendSeriesRanges("Лист", "H1048576", [[1, 0, 0]])).toBeNull();
  });
});

describe("подсветка точек выбранного тренда", () => {
  it("выбирает фактически использованные точки только из исходной серии", () => {
    const chart = newChart("loglog", "s");
    const source = [{ row: 0, x: 1, y: 1 }, { row: 1, x: 0, y: 2 }, { row: 2, x: 4, y: 4 }];
    const base = { name: "Серия", studyId: chart.studyId, marker: "cross" as const, color: "#123456" };
    const data: ChartData = {
      xLabel: "X", yLabel: "Y",
      series: [{ ...base, key: "a", points: source }, { ...base, key: "b", points: [{ row: 1, x: 3, y: 3 }] }],
    };
    const made = makeTrend(chart, data, "a", [0, 1, 2], "axis", 1);
    if (typeof made === "string" || !made.trend) throw Error("Нет тренда");
    expect(trendHighlightPoints(chart, data, made.trend)).toEqual([source[0], source[2]]);
    expect(trendHighlightPoints(chart, data, { ...made.trend, samples: undefined })).toEqual([source[0], source[2]]);
    const [a, b] = data.series;
    expect(trendHighlightPoints(chart, { ...data, series: [b!] }, made.trend)).toEqual([]);
    const edited = { ...a!, points: [{ row: 0, x: 10, y: 1 }, source[2]!] };
    expect(trendHighlightPoints(chart, { ...data, series: [edited, b!] }, made.trend)).toEqual([source[2]]);
  });
});
