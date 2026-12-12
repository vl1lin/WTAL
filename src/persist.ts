/**
 * Сохранение проекта.
 *
 * Схема:
 *   saveProjectDebounced(p) ──► localStorage["wtal.project"]   (автосохранение)
 *   loadProject()           ◄── localStorage                   (при запуске)
 *   exportProjectFile(p)    ──► файл .wtal.json                 (кнопка «Сохранить в файл»)
 *   importProjectFile(text) ──► Project (проверка схемы zod)
 */
import { z } from "zod";
import type { Project } from "./core/types";
import { defaultCalc, emptyProject, ensureMain } from "./core/factory";

const KEY = "wtal.project";

const viewSchema = z.object({ xmin: z.number(), xmax: z.number(), ymin: z.number(), ymax: z.number() });
const axisPoint = z.object({ x: z.number(), y: z.number() });
/** Число; NaN/∞ в JSON сохраняются как null. */
const num = z.union([z.number(), z.null()]).transform((v) => (v === null ? Number.NaN : v));
const dim = z.enum(["time", "pressure", "rate", "temperature", "length", "area", "permeability", "viscosity", "compressibility", "density", "fvf", "fraction", "invariant", "count", "none"]);
const source = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("manual") }),
  z.object({ kind: z.literal("line"), axes: z.enum(["any", "loglog", "semilog", "linear"]), what: z.enum(["slope", "intercept", "yAtX", "xAtY"]), at: z.number(), abs: z.boolean() }),
  z.object({ kind: z.literal("table"), what: z.enum(["pFirst", "pLast", "pMin", "pMax", "dtLast"]) }),
  z.object({ kind: z.literal("study"), what: z.enum(["rate", "tp"]) }),
  z.object({ kind: z.literal("template"), templateId: z.string(), sym: z.string() }),
]);
/** Шаблон расчёта (проект, библиотека браузера, файл .json). */
export const templateSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  params: z.array(
    z.object({ id: z.string(), sym: z.string(), name: z.string(), dim, unit: z.string(), unitText: z.string().optional(), perStudy: z.boolean(), default: num, source }),
  ),
  formulas: z.array(
    z.object({
      id: z.string(),
      sym: z.string(),
      name: z.string(),
      expr: z.string(),
      dim,
      unit: z.string(),
      unitText: z.string().optional(),
      result: z.boolean(),
      agg: z.enum(["mean", "sum", "min", "max", "none"]),
    }),
  ),
});

const fluid = z.object({
  fvf: z.number(),
  viscosity_Pa_s: z.number(),
  compressibility_1_Pa: z.number(),
  density_kg_m3: z.number(),
});

const columnSchema = z.object({
  id: z.string(),
  name: z.string(),
  quantity: z.enum(["time", "datetime", "pressure", "rate", "temperature", "dimensionless", "other"]),
  unit: z.string(),
  cells: z.array(z.string()),
  formula: z.string().optional(),
});

const projectSchema = z.object({
  version: z.literal(1),
  studies: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      columns: z.array(columnSchema),
      roles: z.object({ time: z.string().optional(), pressure: z.string().optional(), rate: z.string().optional() }),
      rateColumns: z.array(columnSchema).default([]),
      rateRoles: z.object({ time: z.string().optional(), rate: z.string().optional() }).default({}),
      rateTimeMode: z.enum(["start", "end"]).optional(),
      isMain: z.boolean().optional(),
      isBuilder: z.boolean().optional(),
      testTypeAuto: z.boolean().optional(),
      dtFrom: z.enum(["rateChange", "firstPoint"]).optional(),
      testType: z.enum(["buildup", "drawdown"]),
      tpSeconds: z.number(),
      rateBeforeM3s: z.number(),
    }),
  ),
  charts: z.array(
    z.object({
      id: z.string(),
      studyId: z.string(),
      name: z.string(),
      kind: z.enum(["loglog", "semilog", "history", "rates", "combo", "flex", "columns", "generalized", "combined"]),
      xLog: z.boolean(),
      yLog: z.boolean(),
      theme: z.enum(["dark", "light"]),
      showGrid: z.boolean(),
      showRateChanges: z.boolean().optional(),
      timeFn: z.enum(["dt", "log", "sqrt", "qrt", "invsqrt"]),
      superposition: z.enum(["none", "buildup", "multirate", "agarwal"]),
      yFn: z.enum(["p", "dp"]),
      normalizeByRate: z.boolean(),
      derivL: z.number(),
      xColumn: z.string().optional(),
      yColumns: z
        .array(z.object({ columnId: z.string(), color: z.string(), marker: z.enum(["cross", "circle", "dot", "line", "step"]), xColumnId: z.string().optional() }))
        .optional(),
      rows: z.array(z.number()).optional(),
      overlayStudyIds: z.array(z.string()).optional(),
      continuationStudyIds: z.array(z.string()).optional(),
      rateOverridesM3s: z.record(z.string(), z.number()).optional(),
      view: viewSchema.optional(),
      defaultView: viewSchema.optional(),
      view2: viewSchema.optional(),
      pointStyle: z.object({ size: z.number(), opacity: z.number(), thin: z.number() }).optional(),
      seriesStyle: z
        .record(z.string(), z.object({ hidden: z.boolean().optional(), color: z.string().optional(), marker: z.enum(["cross", "circle", "dot", "line", "step"]).optional() }))
        .optional(),
      lines: z.array(
        z.object({
          id: z.string(),
          name: z.string(),
          color: z.string(),
          p1: axisPoint.optional(),
          p2: axisPoint.optional(),
          infinite: z.boolean().optional(),
          curve: z.array(axisPoint).optional(),
          trend: z
            .object({
              fit: z.enum(["axis", "linear", "power", "log", "exp", "poly"]),
              degree: z.number(),
              fixedSlope: z.number().optional(),
              seriesKey: z.string(),
              rows: z.array(z.number()),
              samples: z.array(z.tuple([z.number(), z.number(), z.number()])).optional(),
              coeffs: z.array(z.number()),
              r2: z.number(),
            })
            .optional(),
        }),
      ),
      visible: z.boolean(),
      minimized: z.boolean(),
      maximized: z.boolean(),
      rect: z.object({ x: z.number(), y: z.number(), w: z.number(), h: z.number() }),
    }),
  ),
  groups: z.array(z.object({ id: z.string(), name: z.string(), studyIds: z.array(z.string()) })),
  calc: z.object({
    h_m: z.number(),
    fractures: z.number(),
    waterCut: z.number(),
    kRad_m2: z.number(),
    oil: fluid,
    water: fluid,
    rockCompressibility_1_Pa: z.number(),
    perStudy: z.record(
      z.string(),
      z.object({
        rate_m3_s: num,
        porosity: z.number(),
        invariant_Pa_s05: num,
        fluid: z.object({ fvf: z.number(), viscosity_Pa_s: z.number(), compressibility_1_Pa: z.number() }).optional(),
      }),
    ),
    units: z.record(z.string(), z.string()),
    mode: z.enum(["all", "selected", "groups"]),
    selected: z.array(z.string()),
    templates: z.array(templateSchema).optional(),
    activeTask: z.string().optional(),
    tplValues: z
      .record(
        z.string(),
        z.object({
          common: z.record(z.string(), num),
          rows: z.record(z.string(), z.record(z.string(), num)),
          lines: z.record(z.string(), z.record(z.string(), z.string())),
          custom: z.array(z.object({ id: z.string(), name: z.string() })),
          units: z.record(z.string(), z.string()),
        }),
      )
      .optional(),
  }),
});

/**
 * Проверить и привести данные к Project.
 * @param data разобранный JSON
 * @returns проект
 * @throws Error с описанием, если структура не подходит
 */
export function validateProject(data: unknown): Project {
  const r = projectSchema.safeParse(data);
  if (!r.success) throw new Error(`Файл проекта повреждён: ${r.error.issues[0]?.message ?? "неизвестная ошибка"}`);
  return r.data as Project;
}

/**
 * Загрузить проект из localStorage.
 * @returns сохранённый проект или пустой
 */
export function loadProject(): Project {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return emptyProject();
    const p = validateProject(JSON.parse(raw));
    return ensureMain({ ...p, calc: { ...defaultCalc(), ...p.calc } });
  } catch {
    return emptyProject();
  }
}

let timer: ReturnType<typeof setTimeout> | null = null;

/**
 * Сохранить проект в localStorage с задержкой 600 мс (не на каждое нажатие клавиши).
 * @param p проект
 */
export function saveProjectDebounced(p: Project): void {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(p));
    } catch {
      // Переполнение хранилища — проект остаётся в памяти, можно сохранить в файл.
    }
  }, 600);
}

/**
 * Скачать проект файлом.
 * @param p проект
 */
export function exportProjectFile(p: Project): void {
  const blob = new Blob([JSON.stringify(p)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  const d = new Date();
  a.download = `проект-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}.wtal.json`;
  a.click();
  URL.revokeObjectURL(a.href);
}

/**
 * Прочитать проект из текста файла.
 * @param text содержимое файла
 * @returns проект
 */
export function importProjectFile(text: string): Project {
  const p = validateProject(JSON.parse(text));
  return ensureMain({ ...p, calc: { ...defaultCalc(), ...p.calc } });
}
