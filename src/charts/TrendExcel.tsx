import { useState } from "react";
import type { ChartDef, LineDef } from "../core/types";
import { trendExcelRange, trendExcelTsv, trendRowRanges, trendSeriesFormula } from "./trend";

export function TrendExcel({ chart, trend, trendName, samples, seriesName }: {
  chart: ChartDef;
  trend: NonNullable<LineDef["trend"]>;
  trendName: string;
  samples: NonNullable<NonNullable<LineDef["trend"]>["samples"]>;
  seriesName?: string;
}) {
  const [sheet, setSheet] = useState("Расчет площадей");
  const [firstCell, setFirstCell] = useState("H67");
  const [copiedFormula, setCopiedFormula] = useState("");
  const [copied, setCopied] = useState(false);
  const [fallback, setFallback] = useState("");
  if (!samples.length) return <p className="small muted">Точки для Excel недоступны.</p>;
  const transformed = trend.fit === "axis" && (chart.xLog || chart.yLog);
  const fixed = trend.fixedSlope !== undefined;
  const formula = trendSeriesFormula(sheet, firstCell, trendName, samples);
  return (
    <fieldset className="col gap">
      <legend>Точки тренда для Excel</legend>
      {seriesName && <span className="small muted">{seriesName}</span>}
      <label className="lbl small">
        Строки в таблице WTAL
        <input className="input mono small" value={trendRowRanges(samples)} readOnly onFocus={(e) => e.currentTarget.select()} />
      </label>
      <label className="lbl small">
        Название листа
        <input className="input small" value={sheet} onChange={(e) => setSheet(e.target.value)} />
      </label>
      <label className="lbl small">
        С какой ячейки начинается диапазон
        <input className="input mono small" value={firstCell} onChange={(e) => setFirstCell(e.target.value)} />
      </label>
      <span className="small muted">Укажите первую ячейку X всей таблицы без заголовка. Y берётся из столбца справа.</span>
      <label className="lbl small">
        Готовая формула ряда
        <textarea className="input mono small" rows={3} value={formula ?? ""} readOnly onFocus={(e) => e.currentTarget.select()} />
      </label>
      {formula ? (
        <>
          <button type="button" className="btn small" onClick={async () => {
            try {
              await navigator.clipboard.writeText(formula);
              setCopiedFormula(formula);
            } catch {
              setCopiedFormula("");
            }
          }}>
            Копировать формулу ряда
          </button>
          {copiedFormula === formula && <span className="small muted" role="status">Формула скопирована.</span>}
          <span className="small muted">Добавьте ряд к точечной диаграмме, выделите его и вставьте формулу в строку формул Excel.</span>
        </>
      ) : (
        <span className="small muted">Укажите название листа и ячейку в пределах таблицы Excel.</span>
      )}
      <details>
        <summary className="small">Копирование точек на отдельный лист</summary>
        <div className="col gap">
          <button type="button" className="btn small" onClick={async () => {
            const text = trendExcelTsv(chart, trend, samples);
            try {
              await navigator.clipboard.writeText(text);
              setCopied(true);
              setFallback("");
            } catch {
              setFallback(text);
            }
          }}>Копировать точки для Excel</button>
          {copied && <span className="small muted" role="status">Точки скопированы.</span>}
          {fallback && <textarea aria-label="Точки для Excel" value={fallback} readOnly onFocus={(e) => e.currentTarget.select()} />}
          <span className="small muted">Вставьте в A1 пустого листа. Диапазоны для точечной диаграммы:</span>
          <label className="lbl small">
            Значения X
            <input className="input mono small" value={trendExcelRange(0, samples.length)} readOnly onFocus={(e) => e.currentTarget.select()} />
          </label>
          <label className="lbl small">
            Значения Y
            <input className="input mono small" value={trendExcelRange(1, samples.length)} readOnly onFocus={(e) => e.currentTarget.select()} />
          </label>
          <span className="small muted">В окне «Изменение ряда» добавьте имя листа, например <code>=Лист1!{trendExcelRange(0, samples.length)}</code>.</span>
          {transformed && <span className="small muted">Логарифмические координаты уже рассчитаны. В Excel выберите линейный тренд.</span>}
          {fixed && <span className="small muted">Для заданного наклона добавьте готовый ряд тренда из {trendExcelRange(2, samples.length)} с теми же X.</span>}
        </div>
      </details>
      {!trend.samples && <span className="small muted">Точки ранее созданного тренда восстановлены по текущим данным.</span>}
    </fieldset>
  );
}
