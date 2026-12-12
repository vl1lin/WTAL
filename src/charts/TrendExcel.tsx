import { useState } from "react";
import type { ChartDef, LineDef } from "../core/types";
import { trendExcelRange, trendExcelTsv, trendRowRanges } from "./trend";

export function TrendExcel({ chart, trend, samples, seriesName }: {
  chart: ChartDef;
  trend: NonNullable<LineDef["trend"]>;
  samples: NonNullable<NonNullable<LineDef["trend"]>["samples"]>;
  seriesName?: string;
}) {
  const [copied, setCopied] = useState(false);
  const [fallback, setFallback] = useState("");
  if (!samples.length) return <p className="small muted">Точки для Excel недоступны.</p>;
  const transformed = trend.fit === "axis" && (chart.xLog || chart.yLog);
  const fixed = trend.fixedSlope !== undefined;
  return (
    <fieldset className="col gap">
      <legend>Точки тренда для Excel</legend>
      {seriesName && <span className="small muted">{seriesName}</span>}
      <label className="lbl small">
        Строки в таблице WTAL
        <input className="input mono small" value={trendRowRanges(samples)} readOnly onFocus={(e) => e.currentTarget.select()} />
      </label>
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
      {!trend.samples && <span className="small muted">Точки ранее созданного тренда восстановлены по текущим данным.</span>}
    </fieldset>
  );
}
