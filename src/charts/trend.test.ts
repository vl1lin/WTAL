import { describe, expect, it } from "vitest";
import { emptyProject, newChart } from "../core/factory";
import { validateProject } from "../persist";
import type { ChartData } from "./series";
import { makeTrend, trendExcelRange, trendExcelTsv, trendRowRanges, trendSamples, trendSeriesFormula } from "./trend";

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

describe("формула ряда для существующей таблицы Excel", () => {
  it("сохраняет пропуски между выбранными участками", () => {
    expect(trendSeriesFormula("Расчет площадей", "H67", "Тренд 1", [[0, 0, 0], [1, 1, 1], [4, 4, 4]])).toBe(
      `=РЯД("Тренд 1";('Расчет площадей'!$H$67:$H$68;'Расчет площадей'!$H$71);('Расчет площадей'!$I$67:$I$68;'Расчет площадей'!$I$71);2)`,
    );
  });

  it("учитывает переход к следующему столбцу и кавычки в имени", () => {
    expect(trendSeriesFormula("Лист 'А'", "$z$52", 'Тренд "А"', [[3, 0, 0], [4, 1, 1]])).toBe(
      `=РЯД("Тренд ""А""";'Лист ''А'''!$Z$55:$Z$56;'Лист ''А'''!$AA$55:$AA$56;2)`,
    );
    expect(trendSeriesFormula("Лист", "XFD1", "Тренд", [[0, 0, 0]])).toBeNull();
    expect(trendSeriesFormula("Лист", "H1048576", "Тренд", [[1, 0, 0]])).toBeNull();
  });
});
