/**
 * Тесты расчётного ядра: формулы, таблица, производная Бурде, тренды, калькулятор ГРП.
 */
import { describe, expect, it } from "vitest";
import { colIndex, colLetter, parse, shiftFormula } from "./formula";
import { computeSheet, parseDateTime, parsePasted } from "./sheet";
import { baseData, bourdetDerivative, deltaP, effectiveTestType, producingTime, rateEvents, superposedTime } from "./welltest";
import { fitTrend } from "./regression";
import { fractureArea } from "./fracture";
import type { CalcState, Column, Study } from "./types";

const col = (id: string, name: string, cells: string[], formula?: string): Column => ({
  id,
  name,
  quantity: "other",
  unit: "-",
  cells,
  formula,
});
const study = (columns: Column[]): Study => ({
  id: "s",
  name: "s",
  columns,
  roles: {},
  rateColumns: [],
  rateRoles: {},
  testType: "buildup",
  tpSeconds: 0,
  rateBeforeM3s: 0,
});

describe("формулы", () => {
  it("буквы столбцов", () => {
    expect(colLetter(0)).toBe("A");
    expect(colLetter(27)).toBe("AB");
    expect(colIndex("AB")).toBe(27);
  });
  it("разбор и сдвиг ссылок", () => {
    expect(() => parse("=SQRT([Время])+B2*$C$1")).not.toThrow();
    expect(shiftFormula("=(B3-B2)/$D$1", 1, 0)).toBe("=(B4-B3)/$D$1");
    expect(shiftFormula("=A1+[Δp]@-1", 2, 1)).toBe("=B3+[Δp]@-1");
  });
  it("вычисление ячеек, ƒx-столбца и цикла", () => {
    const s = computeSheet(
      study([
        col("a", "Время", ["1", "4", "9"]),
        col("b", "√t", ["", "", ""], "=SQRT([Время])"),
        col("c", "F", ["0", "=(A2-A1)/2", "=(A3-A2)/2"]),
        col("d", "Сумма", ["=SUM(A1:A3)", "=D2", "=IF(A3>5;1;0)"]),
      ]),
    );
    expect(Array.from(s.numeric("b"))).toEqual([1, 2, 3]);
    expect(Array.from(s.numeric("c"))).toEqual([0, 1.5, 2.5]);
    expect(s.value(3, 0)).toBe(14);
    expect(s.display(3, 1)).toBe("#ЦИКЛ");
    expect(s.value(3, 2)).toBe(1);
  });
  it("DIFF и десятичная запятая", () => {
    const s = computeSheet(study([col("a", "P", ["1,5", "2,5", "4"]), col("b", "d", ["", "", ""], "=DIFF([P])")]));
    expect(s.display(1, 0)).toBe("#Н/Д");
    expect(s.value(1, 2)).toBe(1.5);
  });
});

describe("загрузка данных", () => {
  it("даты", () => {
    expect(parseDateTime("12.03.2026 08:30")).toBe(Date.UTC(2026, 2, 12, 8, 30) / 1000);
    expect(parseDateTime("2026-03-12 08:30:15")).toBe(Date.UTC(2026, 2, 12, 8, 30) / 1000 + 15);
  });
  it("разбор вставки с табуляцией и заголовком", () => {
    const r = parsePasted("t\tp\n0\t100,5\n1\t101\n", "auto", true, 0);
    expect(r.headers).toEqual(["t", "p"]);
    expect(r.rows).toEqual([["0", "100,5"], ["1", "101"]]);
  });
});

describe("ГДИС", () => {
  it("производная Бурде для Δp = a·ln t равна a", () => {
    const x = Array.from({ length: 50 }, (_, i) => Math.log(0.1 * 1.2 ** i));
    const y = x.map((v) => 3 * v + 1);
    const d = bourdetDerivative(x, y, 0.1);
    for (const v of d.slice(2, -2)) expect(v).toBeCloseTo(3, 9);
  });
  it("суперпозиция Агарвала", () => {
    const te = superposedTime("dt", "agarwal", 3600, 3600, []);
    expect(te).toBeCloseTo(0.5, 12);
  });
  it("тренд в лог-осях даёт показатель степени", () => {
    const pts = [1, 2, 4, 8, 16].map((x) => ({ x, y: 5 * Math.sqrt(x) }));
    const t = fitTrend(pts, "axis", { xLog: true, yLog: true });
    expect(t?.coeffs[0]).toBeCloseTo(0.5, 12);
    expect(t?.r2).toBeCloseTo(1, 12);
  });
});

describe("калькулятор ГРП (сверка с Excel пользователя)", () => {
  const ATM = 101_325;
  const s: CalcState = {
    h_m: 19,
    fractures: 6,
    waterCut: 0.14,
    kRad_m2: 0.35 * 9.869233e-16,
    oil: { fvf: 1.135, viscosity_Pa_s: 1.44e-3, compressibility_1_Pa: 0.000133 / ATM, density_kg_m3: 870.5 },
    water: { fvf: 1, viscosity_Pa_s: 0.38e-3, compressibility_1_Pa: 0.000044 / ATM, density_kg_m3: 1008 },
    rockCompressibility_1_Pa: 0.000054 / ATM,
    perStudy: {},
    units: {},
    mode: "all",
    selected: [],
  };
  it.each([
    [5, 0.3, 0.22, 1.12, 0.51, 0.00018],
    [12, 0.6, 0.18, 1.25, 0.75, 0.00021],
  ])("повторяет формулы книги для дебита %s м³/сут", (q, m, phi, fvf, mu, ct) => {
    const fluid = { fvf, viscosity_Pa_s: mu * 1e-3, compressibility_1_Pa: ct / 1e5 };
    const kExcel = (0.35 / s.fractures) * 1e-15 * 1.02;
    const muExcel = mu * 1e-8 / 3600;
    const area = 2 * (q * fvf / 24) * Math.sqrt(muExcel / (kExcel * phi * ct)) / (m * Math.sqrt(Math.PI));
    const r = fractureArea(s, q / 86400, phi, m * ATM / 60, fluid);
    expect(r.area_m2).toBeCloseTo(area, 9);
    expect(r.sumHalfLength_m).toBeCloseTo(area / (4 * s.h_m), 9);
    expect(r.meanLength_m).toBeCloseTo(area / (4 * s.h_m * s.fractures), 9);
  });
});

describe("раздельные таблицы давления и дебитов", () => {
  const mk = (pTime: string[], p: string[], qTime: string[], q: string[], dates = false, qDates = dates): Study => ({
    id: "s",
    name: "s",
    columns: [
      { id: "t", name: "t", quantity: dates ? "datetime" : "time", unit: "h", cells: pTime },
      { id: "p", name: "p", quantity: "pressure", unit: "atm", cells: p },
    ],
    roles: { time: "t", pressure: "p" },
    rateColumns: [
      { id: "qt", name: "qt", quantity: qDates ? "datetime" : "time", unit: "h", cells: qTime },
      { id: "q", name: "q", quantity: "rate", unit: "m3/d", cells: q },
    ],
    rateRoles: { time: "qt", rate: "q" },
    testType: "buildup",
    tpSeconds: 0,
    rateBeforeM3s: 0,
  });
  it("Δt и p0 — от последнего изменения дебита, tp — длительность работы", () => {
    const st = mk(["0", "2", "5", "6", "8"], ["150", "149", "148", "155", "157"], ["-100", "5"], ["22", "0"]);
    const b = baseData(st, computeSheet(st));
    expect(b.tStart_s).toBe(5 * 3600);
    expect(b.dt_s).toEqual([-5, -3, 0, 1, 3].map((h) => h * 3600));
    expect(deltaP(st, b)[3]).toBeCloseTo(7 * 101_325, 6);
    const ev = rateEvents(st, b);
    expect(ev.map((e) => e.t_s / 3600)).toEqual([-105, 0]);
    expect(producingTime(st, ev, b) / 3600).toBeCloseTo(105, 9);
  });
  it("даты в обеих таблицах совмещаются по абсолютному времени", () => {
    const st = mk(
      ["12.03.2026 08:00", "12.03.2026 10:00", "12.03.2026 11:00"],
      ["150", "151", "153"],
      ["01.03.2026 00:00", "12.03.2026 10:00"],
      ["22", "0"],
      true,
    );
    const b = baseData(st, computeSheet(st));
    expect(b.tStart_s).toBe(2 * 3600);
    expect(b.p0_Pa).toBeCloseTo(151 * 101_325, 6);
  });
  it("дебиты числом при давлении-дате считаются от первой строки давления", () => {
    const st = mk(["12.03.2026 08:00", "12.03.2026 10:00"], ["150", "151"], ["-24", "1"], ["22", "0"], true, false);
    const b = baseData(st, computeSheet(st));
    expect(b.tStart_s).toBe(3600);
  });
  it("тип периода определяется по направлению изменения дебита", () => {
    const st = mk(["0", "5", "6"], ["150", "148", "140"], ["-100", "-50", "5"], ["22", "0", "30"]);
    const b = baseData(st, computeSheet(st));
    expect(effectiveTestType(st, b)).toBe("drawdown");
    expect(deltaP(st, b)[2]).toBeCloseTo(8 * 101_325, 6);
  });
  it("время дебитов = конец режима (как в Saphir): режимы сдвигаются на один", () => {
    // Конец режимов: 22 м³/сут до 5 ч, затем 0 до 10 ч → остановка в 5 ч.
    const st = { ...mk(["0", "2", "5", "6", "8"], ["150", "149", "148", "155", "157"], ["5", "10"], ["22", "0"]), rateTimeMode: "end" as const };
    const b = baseData(st, computeSheet(st));
    expect(b.rates?.map((r) => r.t_s / 3600)).toEqual([0, 5]);
    expect(b.tStart_s).toBe(5 * 3600);
    expect(effectiveTestType(st, b)).toBe("buildup");
  });
  it("смена дебита и отклик давления совпадают по времени (даты)", () => {
    const st = mk(
      ["01.03.2026 00:00", "01.03.2026 10:00", "01.03.2026 10:30", "01.03.2026 12:00"],
      ["200", "180", "185", "190"],
      ["28.02.2026 00:00", "01.03.2026 10:00"],
      ["50", "0"],
      true,
    );
    const b = baseData(st, computeSheet(st));
    // Остановка в 10:00 = 10 ч от начала записи давления — там же, где начинается рост давления.
    expect(b.rates?.map((r) => r.t_s / 3600)).toEqual([-24, 10]);
    expect(b.tStart_s / 3600).toBe(10);
    expect(b.dt_s.map((t) => t / 3600)).toEqual([-10, 0, 0.5, 2]);
  });
  it("ручной тип и отсчёт Δt от первой точки", () => {
    const base = mk(["0", "2", "5", "6", "8"], ["150", "149", "148", "155", "157"], ["-100", "5"], ["22", "0"]);
    const st = { ...base, testTypeAuto: false, testType: "drawdown" as const, dtFrom: "firstPoint" as const };
    const b = baseData(st, computeSheet(st));
    expect(b.tStart_s).toBe(0);
    expect(effectiveTestType(st, b)).toBe("drawdown");
    expect(deltaP(st, b)[1]).toBeCloseTo(1 * 101_325, 6);
    const ev = rateEvents(st, b);
    expect(ev.map((e) => e.t_s / 3600)).toEqual([-100]);
  });
  it("без таблицы дебитов — прежнее поведение (от первой строки)", () => {
    const st = { ...mk(["0", "1"], ["150", "151"], [], []), rateColumns: [], rateRoles: {} };
    const b = baseData(st, computeSheet(st));
    expect(b.tStart_s).toBe(0);
    expect(b.rates).toBeNull();
  });
});
