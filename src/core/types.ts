/**
 * Модель данных проекта.
 *
 * Схема:
 *   Project
 *   ├─ studies: Study[]            — «Главная страница» (isMain: вся история скважины) и исследования (КВД_1 …),
 *   │                                 созданные из выделенных на главной странице участков
 *   │    ├─ columns: Column[]      — таблица давления: время, давление, ƒx-столбцы, пустые столбцы
 *   │    └─ rateColumns: Column[]  — таблица дебитов (история режимов): время начала режима, дебит
 *   ├─ charts: ChartDef[]          — графики; каждый принадлежит исследованию (studyId)
 *   │    └─ lines: LineDef[]       — прямые (по 2 точкам и линии тренда) в координатах осей
 *   ├─ groups: StudyGroup[]        — группы исследований для калькулятора
 *   └─ calc: CalcState             — входные данные калькулятора (в СИ)
 *
 * Все значения ячеек хранятся строками (как ввёл пользователь), числа вычисляются
 * модулем core/sheet.ts. Физические расчёты (core/welltest.ts) работают в СИ.
 */
import type { Dimension } from "./units";

/** Физический смысл столбца. */
export type Quantity =
  | "time"
  | "datetime"
  | "pressure"
  | "rate"
  | "temperature"
  | "dimensionless"
  | "other";

/** Столбец таблицы исследования. */
export interface Column {
  id: string;
  name: string;
  quantity: Quantity;
  /** Ключ единицы из core/units.ts (например "h", "atm", "m3/d"). */
  unit: string;
  /** Сырые значения ячеек: число ("12,5"), текст или формула ("=B2-B1"). */
  cells: string[];
  /** Формула столбца (ƒx) — применяется к ячейкам без собственного значения. */
  formula?: string;
}

/** Тип исследования — влияет на расчёт Δp и суперпозиции. */
export type TestType = "buildup" | "drawdown";

/** Какая таблица исследования: давление или дебиты. */
export type TablePart = "p" | "q";

export interface Study {
  id: string;
  name: string;
  /** Таблица давления. */
  columns: Column[];
  /** Какие столбцы таблицы давления считаются временем, давлением и (устар.) дебитом. */
  roles: { time?: string; pressure?: string; rate?: string };
  /** Таблица дебитов: каждая строка — режим, время в ней — начало режима. */
  rateColumns: Column[];
  rateRoles: { time?: string; rate?: string };
  /** Что означает время в таблице дебитов: начало режима (по умолчанию) или его конец (как в выгрузках Saphir). */
  rateTimeMode?: "start" | "end";
  /** Тип периода определяется по дебитам (по умолчанию) или задан вручную полем testType. */
  testTypeAuto?: boolean;
  /** Отсчёт Δt: от последней смены дебита (по умолчанию) или от первой строки давления. */
  dtFrom?: "rateChange" | "firstPoint";
  /** Исследование построителя графиков: только графики с загруженными данными (без пересчёта). */
  isBuilder?: boolean;
  /** Главная страница: вся история скважины, из неё создаются исследования. */
  isMain?: boolean;
  testType: TestType;
  /** Время работы до остановки tp, с — используется, только если таблица дебитов пуста. */
  tpSeconds: number;
  /** Дебит до остановки, м³/с — используется, только если таблица дебитов пуста. */
  rateBeforeM3s: number;
}

/** Функция времени для оси X. */
export type TimeFn = "dt" | "log" | "sqrt" | "qrt" | "invsqrt";
/** Способ суперпозиции. */
export type Superposition = "none" | "buildup" | "multirate" | "agarwal";

/** combo — два графика в одном окне: давление сверху, дебит снизу, общая ось времени. */
export type ChartKind = "loglog" | "semilog" | "history" | "rates" | "combo" | "flex" | "columns" | "generalized" | "combined";

/** Вид линии тренда. "axis" — прямая в текущих осях (наклон на log-log = показатель степени). */
export type FitType = "axis" | "linear" | "power" | "log" | "exp" | "poly";

/** Точка в координатах осей (для лог-оси хранится log10 значения). */
export interface AxisPoint {
  x: number;
  y: number;
}

export interface LineDef {
  id: string;
  name: string;
  color: string;
  /** Прямая в координатах осей (для "two-point" и тренда "axis"). */
  p1?: AxisPoint;
  p2?: AxisPoint;
  /**
   * Прямая продолжается за точки p1, p2 до границ графика.
   * Не задано — бесконечная (прямые до версии с отрезками и тренды); отрезок — false.
   */
  infinite?: boolean;
  /** Кривая через узлы (координаты осей) — сглаженная линия через точки. */
  curve?: AxisPoint[];
  /** Тренд: тип аппроксимации, по каким строкам и серии построен, коэффициенты. */
  trend?: {
    fit: FitType;
    degree: number;
    fixedSlope?: number;
    seriesKey: string;
    rows: number[];
    /** Фактически использованные точки на момент расчёта [строка таблицы, X, Y]. */
    samples?: [number, number, number][];
    /** Коэффициенты в «естественном» виде, см. core/regression.ts. */
    coeffs: number[];
    r2: number;
  };
}

/** Видимая область графика в координатах осей. */
export interface View {
  xmin: number;
  xmax: number;
  ymin: number;
  ymax: number;
}

export interface WindowRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ChartDef {
  id: string;
  studyId: string;
  name: string;
  kind: ChartKind;
  xLog: boolean;
  yLog: boolean;
  theme: "dark" | "light";
  showGrid: boolean;
  /** Показывать отметки смены дебита на графике истории давления и дебита. */
  showRateChanges?: boolean;
  /** Параметры произвольного графика. */
  timeFn: TimeFn;
  superposition: Superposition;
  yFn: "p" | "dp";
  normalizeByRate: boolean;
  /** Сглаживание производной Бурде L (в логарифмических циклах ln). */
  derivL: number;
  /** Для графика по столбцам: X и Y-серии. */
  xColumn?: string;
  /** Серии Y; у серии может быть свой столбец X (наложение выгрузок с разными точками по времени). */
  yColumns?: { columnId: string; color: string; marker: Marker; xColumnId?: string }[];
  /** Вид точек: размер маркера (множитель), непрозрачность 0..1, прореживание (каждая N-я точка). */
  pointStyle?: { size: number; opacity: number; thin: number };
  /** Настройки отдельных серий по ключу серии: скрыть, цвет, маркер. */
  seriesStyle?: Record<string, { hidden?: boolean; color?: string; marker?: Marker }>;
  /** Ограничение строк (график по выделенным данным). */
  rows?: number[];
  /** Дополнительные исследования для наложения (только log-log производные). */
  overlayStudyIds?: string[];
  /** Исследования после первого (studyId) в порядке сшивки совмещённого графика. */
  continuationStudyIds?: string[];
  /** Ручной постоянный дебит для исследования на обобщённом или совмещённом графике, м³/с. */
  rateOverridesM3s?: Record<string, number>;
  view?: View;
  defaultView?: View;
  /** Нижний график (дебит) в виде combo: своя ось Y, ось X общая с view. */
  view2?: View;
  lines: LineDef[];
  visible: boolean;
  minimized: boolean;
  maximized: boolean;
  rect: WindowRect;
}

export type Marker = "cross" | "circle" | "dot" | "line" | "step";

export interface StudyGroup {
  id: string;
  name: string;
  studyIds: string[];
}

/** Входные данные калькулятора, все в СИ. */
/** Откуда параметр шаблона берёт значение. */
export type ParamSource =
  | { kind: "manual" }
  /** Прямая на графике исследования: величина в единицах графика (атм, ч, м³/сут …). */
  | { kind: "line"; axes: "any" | "loglog" | "semilog" | "linear"; what: "slope" | "intercept" | "yAtX" | "xAtY"; at: number; abs: boolean }
  /** Давление/время анализируемого периода из таблицы исследования. */
  | { kind: "table"; what: "pFirst" | "pLast" | "pMin" | "pMax" | "dtLast" }
  /** Свойство исследования. */
  | { kind: "study"; what: "rate" | "tp" }
  /** Результат другого шаблона для того же исследования. */
  | { kind: "template"; templateId: string; sym: string };

/** Исходный параметр шаблона расчёта. */
export interface TplParam {
  id: string;
  /** Обозначение в формулах. */
  sym: string;
  name: string;
  /** Величина и единица, в которой значение подставляется в формулу. */
  dim: Dimension;
  unit: string;
  /** Подпись единицы для величины «—» (без пересчёта). */
  unitText?: string;
  /** true — своё значение у каждого исследования, false — одно общее. */
  perStudy: boolean;
  /** Значение по умолчанию в СИ (NaN — нет). */
  default: number;
  source: ParamSource;
}

/** Формула шаблона: вычисляется по порядку, может ссылаться на параметры и формулы выше. */
export interface TplFormula {
  id: string;
  sym: string;
  name: string;
  expr: string;
  /** Величина и единица, в которой формула даёт результат. */
  dim: Dimension;
  unit: string;
  unitText?: string;
  /** Результат выводится в таблицу калькулятора; иначе — промежуточный. */
  result: boolean;
  /** Итог по группе. */
  agg: "mean" | "sum" | "min" | "max" | "none";
}

/** Пользовательский шаблон расчёта. */
export interface CalcTemplate {
  id: string;
  name: string;
  description: string;
  params: TplParam[];
  formulas: TplFormula[];
}

/** Значения калькулятора для одного шаблона (всё в СИ). */
export interface TplValues {
  /** Общие параметры: sym → значение. */
  common: Record<string, number>;
  /** Свои значения (переопределения) по строкам: rowId → sym → значение. */
  rows: Record<string, Record<string, number>>;
  /** Выбранная прямая: rowId → sym → lineId. */
  lines: Record<string, Record<string, string>>;
  /** Свои строки расчёта, не связанные с исследованиями. */
  custom: { id: string; name: string }[];
  /** Единицы отображения: sym → ключ единицы. */
  units: Record<string, string>;
}

export interface CalcState {
  h_m: number;
  fractures: number;
  waterCut: number;
  kRad_m2: number;
  oil: FluidProps;
  water: FluidProps;
  rockCompressibility_1_Pa: number;
  perStudy: Record<string, {
    rate_m3_s: number;
    porosity: number;
    invariant_Pa_s05: number;
    /** Готовые свойства смеси для исследования (столбцы N:P книги), в СИ. */
    fluid?: MixtureProperties;
  }>;
  /** Выбранные единицы отображения для каждого поля калькулятора. */
  units: Record<string, string>;
  mode: "all" | "selected" | "groups";
  selected: string[];
  /** Пользовательские шаблоны расчётов. */
  templates?: CalcTemplate[];
  /** Активная задача: "fracture" (встроенная) или id шаблона. */
  activeTask?: string;
  /** Значения калькулятора по шаблонам: templateId → значения. */
  tplValues?: Record<string, TplValues>;
}

export interface MixtureProperties {
  fvf: number;
  viscosity_Pa_s: number;
  compressibility_1_Pa: number;
}

export interface FluidProps extends MixtureProperties {
  density_kg_m3: number;
}

export interface Project {
  version: 1;
  studies: Study[];
  charts: ChartDef[];
  groups: StudyGroup[];
  calc: CalcState;
}
